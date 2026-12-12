const Channel = require('../models/Channel');
const Message = require('../models/Message');
const VoiceSession = require('../models/VoiceSession');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { sanitizeText } = require('../utils/sanitize');
const { recordAuditLog } = require('../services/auditService');
const { getSocketIO } = require('../services/notificationService');

const createChannel = asyncHandler(async (req, res) => {
  const rawName = sanitizeText(req.body.name || '');
  const formattedName = rawName
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 60);

  if (!formattedName) {
    throw new AppError('Channel name must contain letters or numbers', 400);
  }

  const type = ['text', 'voice', 'video'].includes(req.body.type) ? req.body.type : 'text';
  const topic = sanitizeText(req.body.topic || '').slice(0, 300);
  const isPrivate = Boolean(req.body.isPrivate);
  const allowedRoles = Array.isArray(req.body.allowedRoles) ? req.body.allowedRoles : [];

  const count = await Channel.countDocuments({ server: req.server._id });

  const channel = await Channel.create({
    name: formattedName,
    topic,
    type,
    server: req.server._id,
    position: count,
    isPrivate,
    allowedRoles,
    createdBy: req.user._id,
  });

  req.server.channels.push(channel._id);
  await req.server.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'CHANNEL_CREATE',
    targetType: 'channel',
    targetId: channel._id,
    targetLabel: `#${channel.name}`,
    details: { type },
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:channel_created', {
      serverId: req.server._id.toString(),
      channel,
    });
  }

  res.status(201).json({
    success: true,
    channel,
  });
});

const updateChannel = asyncHandler(async (req, res) => {
  const channel = req.channel;
  const { name, topic, isPrivate, allowedRoles, position } = req.body;

  if (name !== undefined) {
    const formatted = sanitizeText(name)
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-_]/g, '')
      .slice(0, 60);
    if (!formatted) throw new AppError('Invalid channel name', 400);
    channel.name = formatted;
  }

  if (topic !== undefined) channel.topic = sanitizeText(topic).slice(0, 300);
  if (typeof isPrivate === 'boolean') channel.isPrivate = isPrivate;
  if (Array.isArray(allowedRoles)) channel.allowedRoles = allowedRoles;
  if (typeof position === 'number') channel.position = position;

  await channel.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'CHANNEL_UPDATE',
    targetType: 'channel',
    targetId: channel._id,
    targetLabel: `#${channel.name}`,
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:channel_updated', {
      serverId: req.server._id.toString(),
      channel,
    });
  }

  res.json({
    success: true,
    channel,
  });
});

const deleteChannel = asyncHandler(async (req, res) => {
  const channel = req.channel;
  const remaining = await Channel.countDocuments({ server: req.server._id });
  if (remaining <= 1) {
    throw new AppError('A server must have at least one channel', 400);
  }

  req.server.channels = req.server.channels.filter(
    (cid) => cid.toString() !== channel._id.toString()
  );
  await req.server.save();

  await Message.deleteMany({ channel: channel._id });
  await channel.deleteOne();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'CHANNEL_DELETE',
    targetType: 'channel',
    targetId: channel._id,
    targetLabel: `#${channel.name}`,
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:channel_deleted', {
      serverId: req.server._id.toString(),
      channelId: channel._id.toString(),
    });
  }

  res.json({
    success: true,
    message: 'Channel deleted',
  });
});

const getChannelDetails = asyncHandler(async (req, res) => {
  const channel = req.channel;

  if (channel.isPrivate && !req.isServerOwner && !req.permissions.manageChannels) {
    const memberRoleIds = new Set(
      (req.serverMember?.roles || []).map((r) => (r._id || r).toString())
    );
    const hasAccess = (channel.allowedRoles || []).some((rid) =>
      memberRoleIds.has(rid.toString())
    );
    if (!hasAccess) {
      throw new AppError('You do not have access to this private channel', 403);
    }
  }

  const [pinnedMessages, activeVoiceSession] = await Promise.all([
    Message.find({ channel: channel._id, isPinned: true, isDeleted: false })
      .populate('sender', 'username displayName avatar status')
      .sort({ createdAt: -1 }),
    VoiceSession.findOne({ channel: channel._id, status: 'active' }).populate(
      'participants.user',
      'username displayName avatar status'
    ),
  ]);

  res.json({
    success: true,
    channel,
    pinnedMessages,
    activeVoiceSession,
  });
});

const searchChannels = asyncHandler(async (req, res) => {
  const q = sanitizeText(req.query.q || '');
  const filter = { server: req.server._id };
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { topic: regex }];
  }
  const channels = await Channel.find(filter).sort({ position: 1 });
  res.json({ success: true, channels });
});

module.exports = {
  createChannel,
  updateChannel,
  deleteChannel,
  getChannelDetails,
  searchChannels,
};
