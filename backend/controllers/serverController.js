const crypto = require('crypto');
const Server = require('../models/Server');
const Channel = require('../models/Channel');
const Role = require('../models/Role');
const Message = require('../models/Message');
const Invitation = require('../models/Invitation');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { sanitizeText } = require('../utils/sanitize');
const {
  DEFAULT_ROLE_TEMPLATES,
  PERMISSION_KEYS,
  computeMemberPermissions,
  getHighestRolePosition,
} = require('../utils/permissions');
const { uploadBuffer, deleteStoredFile } = require('../services/storageService');
const { recordAuditLog } = require('../services/auditService');
const { getSocketIO } = require('../services/notificationService');

async function addMemberToServer(server, userId) {
  const uid = userId.toString();
  const isBanned = (server.bans || []).some((b) => b.user.toString() === uid);
  if (isBanned) {
    throw new AppError('You are banned from this server', 403);
  }

  const alreadyMember = server.members.some((m) => m.user.toString() === uid);
  if (alreadyMember) {
    return false;
  }

  let defaultRole = server.defaultRole;
  if (!defaultRole) {
    const found = await Role.findOne({ server: server._id, isDefault: true });
    defaultRole = found?._id;
  }

  server.members.push({
    user: userId,
    roles: defaultRole ? [defaultRole] : [],
    joinedAt: new Date(),
  });
  await server.save();

  await User.findByIdAndUpdate(userId, { $addToSet: { servers: server._id } });

  const io = getSocketIO();
  if (io) {
    const userDoc = await User.findById(userId);
    io.to(`server:${server._id}`).emit('server:member_joined', {
      serverId: server._id.toString(),
      member: {
        user: userDoc?.toPublicProfile(),
        roles: defaultRole ? [defaultRole] : [],
        joinedAt: new Date(),
      },
    });
  }
  return true;
}

const createServer = asyncHandler(async (req, res) => {
  const name = sanitizeText(req.body.name);
  const description = sanitizeText(req.body.description || '');
  const category = req.body.category || 'General';
  const isPublic = req.body.isPublic !== false && req.body.isPublic !== 'false';
  const bannerColor = /^#[0-9A-Fa-f]{6}$/.test(req.body.bannerColor || '')
    ? req.body.bannerColor
    : '#6366F1';

  const server = await Server.create({
    name,
    description,
    category,
    isPublic,
    bannerColor,
    owner: req.user._id,
    members: [],
    channels: [],
  });

  // Create default roles
  const createdRoles = {};
  for (const [roleName, tpl] of Object.entries(DEFAULT_ROLE_TEMPLATES)) {
    const role = await Role.create({
      server: server._id,
      name: roleName,
      color: tpl.color,
      position: tpl.position,
      isSystem: tpl.isSystem,
      isDefault: tpl.isDefault,
      permissions: tpl.permissions,
    });
    createdRoles[roleName] = role;
  }

  // Create starter channels
  const [generalText, loungeVoice, videoRoom] = await Promise.all([
    Channel.create({
      name: 'general',
      topic: `Welcome to ${name}!`,
      type: 'text',
      server: server._id,
      position: 0,
      createdBy: req.user._id,
    }),
    Channel.create({
      name: 'voice-lounge',
      topic: 'Drop in for voice chat',
      type: 'voice',
      server: server._id,
      position: 1,
      createdBy: req.user._id,
    }),
    Channel.create({
      name: 'video-stage',
      topic: 'HD video calls & screen sharing',
      type: 'video',
      server: server._id,
      position: 2,
      createdBy: req.user._id,
    }),
  ]);

  server.defaultRole = createdRoles.Member._id;
  server.channels = [generalText._id, loungeVoice._id, videoRoom._id];
  server.members = [
    {
      user: req.user._id,
      roles: [createdRoles.Owner._id],
      joinedAt: new Date(),
    },
  ];
  await server.save();

  await User.findByIdAndUpdate(req.user._id, { $addToSet: { servers: server._id } });

  await recordAuditLog({
    server: server._id,
    actor: req.user._id,
    action: 'SERVER_CREATE',
    targetType: 'server',
    targetId: server._id,
    targetLabel: server.name,
  });

  const populated = await Server.findById(server._id)
    .populate('channels')
    .populate('members.user', 'username displayName avatar status customStatus lastSeen')
    .populate('members.roles');

  res.status(201).json({
    success: true,
    server: populated,
  });
});

const getMyServers = asyncHandler(async (req, res) => {
  const servers = await Server.find({
    $or: [{ owner: req.user._id }, { 'members.user': req.user._id }],
  })
    .populate('channels')
    .sort({ createdAt: 1 });

  res.json({
    success: true,
    servers,
  });
});

const discoverServers = asyncHandler(async (req, res) => {
  const q = sanitizeText(req.query.q || '');
  const category = req.query.category || '';

  const filter = { isPublic: true };
  if (category && category !== 'All') {
    filter.category = category;
  }
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: regex }, { description: regex }, { tags: regex }];
  }

  const servers = await Server.find(filter)
    .select('name description icon bannerColor category tags members channels owner createdAt')
    .populate('owner', 'username displayName avatar')
    .sort({ createdAt: -1 })
    .limit(40);

  const formatted = servers.map((s) => {
    const obj = s.toObject();
    obj.memberCount = s.members?.length || 0;
    obj.channelCount = s.channels?.length || 0;
    obj.isMember = s.members?.some((m) => m.user.toString() === req.user._id.toString());
    delete obj.members;
    return obj;
  });

  res.json({
    success: true,
    servers: formatted,
  });
});

const getServerById = asyncHandler(async (req, res) => {
  const server = await Server.findById(req.server._id)
    .populate({ path: 'channels', options: { sort: { position: 1, createdAt: 1 } } })
    .populate('members.user', 'username displayName avatar status customStatus lastSeen bio')
    .populate('members.roles')
    .populate('bans.user', 'username displayName avatar')
    .populate('bans.bannedBy', 'username displayName');

  const roles = await Role.find({ server: server._id }).sort({ position: -1 });
  const myPermissions = computeMemberPermissions(server, req.user._id);

  // Filter private channels unless user has manageChannels or matching role
  const memberRoleIds = new Set(
    (req.serverMember?.roles || []).map((r) => (r._id || r).toString())
  );
  const visibleChannels = (server.channels || []).filter((ch) => {
    if (!ch.isPrivate || req.isServerOwner || myPermissions.manageChannels) return true;
    return (ch.allowedRoles || []).some((rid) => memberRoleIds.has(rid.toString()));
  });

  const serverObj = server.toObject();
  serverObj.channels = visibleChannels;
  if (!req.isServerOwner && !myPermissions.banMembers) {
    delete serverObj.bans;
  }

  res.json({
    success: true,
    server: serverObj,
    roles,
    permissions: myPermissions,
    isOwner: req.isServerOwner,
  });
});

const updateServer = asyncHandler(async (req, res) => {
  const server = req.server;
  const { name, description, isPublic, category, tags, bannerColor } = req.body;

  if (name !== undefined) {
    const cleaned = sanitizeText(name);
    if (cleaned.length < 2 || cleaned.length > 80) {
      throw new AppError('Server name must be 2 to 80 characters', 400);
    }
    server.name = cleaned;
  }
  if (description !== undefined) server.description = sanitizeText(description).slice(0, 500);
  if (typeof isPublic === 'boolean') server.isPublic = isPublic;
  if (
    category &&
    ['General', 'Gaming', 'Technology', 'Education', 'Creative', 'Music', 'Community'].includes(
      category
    )
  ) {
    server.category = category;
  }
  if (Array.isArray(tags)) {
    server.tags = tags.map((t) => sanitizeText(String(t)).slice(0, 24)).filter(Boolean).slice(0, 8);
  }
  if (bannerColor && /^#[0-9A-Fa-f]{6}$/.test(bannerColor)) {
    server.bannerColor = bannerColor;
  }

  await server.save();

  await recordAuditLog({
    server: server._id,
    actor: req.user._id,
    action: 'SERVER_UPDATE',
    targetType: 'server',
    targetId: server._id,
    targetLabel: server.name,
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${server._id}`).emit('server:updated', {
      serverId: server._id.toString(),
      name: server.name,
      description: server.description,
      icon: server.icon,
      bannerColor: server.bannerColor,
    });
  }

  res.json({
    success: true,
    server,
  });
});

const uploadServerIcon = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Please choose an image file', 400);
  if (!req.file.mimetype.startsWith('image/')) {
    throw new AppError('Server icon must be an image', 400);
  }

  const prevPublicId = req.server.iconPublicId;
  const uploaded = await uploadBuffer(req.file, 'connectx/servers');

  req.server.icon = uploaded.url;
  req.server.iconPublicId = uploaded.publicId;
  await req.server.save();

  if (prevPublicId) {
    await deleteStoredFile(prevPublicId, 'image');
  }

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'SERVER_ICON_UPDATE',
    targetType: 'server',
    targetId: req.server._id,
    targetLabel: req.server.name,
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:updated', {
      serverId: req.server._id.toString(),
      icon: req.server.icon,
    });
  }

  res.json({
    success: true,
    icon: uploaded.url,
    server: req.server,
  });
});

const deleteServer = asyncHandler(async (req, res) => {
  if (!req.isServerOwner) {
    throw new AppError('Only the server owner can delete this server', 403);
  }

  const serverId = req.server._id;
  await Promise.all([
    Channel.deleteMany({ server: serverId }),
    Message.deleteMany({ server: serverId }),
    Role.deleteMany({ server: serverId }),
    Invitation.deleteMany({ server: serverId }),
    AuditLog.deleteMany({ server: serverId }),
    User.updateMany({ servers: serverId }, { $pull: { servers: serverId } }),
    Server.findByIdAndDelete(serverId),
  ]);

  const io = getSocketIO();
  if (io) {
    io.to(`server:${serverId}`).emit('server:deleted', { serverId: serverId.toString() });
  }

  res.json({
    success: true,
    message: 'Server deleted successfully',
  });
});

const joinPublicServer = asyncHandler(async (req, res) => {
  const server = await Server.findById(req.params.serverId);
  if (!server) throw new AppError('Server not found', 404);
  if (!server.isPublic) {
    throw new AppError('This server is private. Join using an invitation link.', 403);
  }

  await addMemberToServer(server, req.user._id);
  const populated = await Server.findById(server._id).populate('channels');

  res.json({
    success: true,
    message: `Joined ${server.name}`,
    server: populated,
  });
});

const leaveServer = asyncHandler(async (req, res) => {
  if (req.isServerOwner) {
    throw new AppError('Server owner must transfer ownership before leaving', 400);
  }

  req.server.members = req.server.members.filter(
    (m) => m.user.toString() !== req.user._id.toString()
  );
  await req.server.save();
  await User.findByIdAndUpdate(req.user._id, { $pull: { servers: req.server._id } });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:member_left', {
      serverId: req.server._id.toString(),
      userId: req.user._id.toString(),
    });
  }

  res.json({
    success: true,
    message: `Left ${req.server.name}`,
  });
});

const transferOwnership = asyncHandler(async (req, res) => {
  if (!req.isServerOwner) {
    throw new AppError('Only the current owner can transfer ownership', 403);
  }

  const { targetUserId } = req.body;
  if (!targetUserId || targetUserId === req.user._id.toString()) {
    throw new AppError('Please select another member to transfer ownership to', 400);
  }

  const targetMember = req.server.members.find(
    (m) => m.user.toString() === targetUserId.toString()
  );
  if (!targetMember) {
    throw new AppError('Target user must be a member of this server', 404);
  }

  const ownerRole = await Role.findOne({ server: req.server._id, name: 'Owner' });
  const memberRole = await Role.findOne({ server: req.server._id, isDefault: true });

  const currentOwnerMember = req.server.members.find(
    (m) => m.user.toString() === req.user._id.toString()
  );

  if (ownerRole) {
    if (currentOwnerMember) {
      currentOwnerMember.roles = currentOwnerMember.roles.filter(
        (r) => (r._id || r).toString() !== ownerRole._id.toString()
      );
      if (memberRole && currentOwnerMember.roles.length === 0) {
        currentOwnerMember.roles.push(memberRole._id);
      }
    }
    const alreadyHasOwner = targetMember.roles.some(
      (r) => (r._id || r).toString() === ownerRole._id.toString()
    );
    if (!alreadyHasOwner) targetMember.roles.push(ownerRole._id);
  }

  req.server.owner = targetUserId;
  await req.server.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'OWNERSHIP_TRANSFER',
    targetType: 'member',
    targetId: targetUserId,
    targetLabel: targetUserId,
  });

  res.json({
    success: true,
    message: 'Server ownership transferred successfully',
  });
});

const createInvite = asyncHandler(async (req, res) => {
  const { expiresInHours, maxUses } = req.body;
  const code = crypto.randomBytes(4).toString('hex');

  let expiresAt = null;
  if (expiresInHours && Number(expiresInHours) > 0) {
    expiresAt = new Date(Date.now() + Number(expiresInHours) * 60 * 60 * 1000);
  }

  const invite = await Invitation.create({
    code,
    server: req.server._id,
    inviter: req.user._id,
    expiresAt,
    maxUses: maxUses && Number(maxUses) > 0 ? Number(maxUses) : null,
  });

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'INVITE_CREATE',
    targetType: 'invite',
    targetId: invite._id,
    targetLabel: invite.code,
  });

  res.status(201).json({
    success: true,
    invite,
  });
});

const getServerInvites = asyncHandler(async (req, res) => {
  const invites = await Invitation.find({
    server: req.server._id,
    isRevoked: false,
  })
    .populate('inviter', 'username displayName avatar')
    .sort({ createdAt: -1 });

  res.json({
    success: true,
    invites,
  });
});

const revokeInvite = asyncHandler(async (req, res) => {
  const invite = await Invitation.findOne({
    _id: req.params.inviteId,
    server: req.server._id,
  });
  if (!invite) throw new AppError('Invitation not found', 404);

  invite.isRevoked = true;
  await invite.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'INVITE_REVOKE',
    targetType: 'invite',
    targetId: invite._id,
    targetLabel: invite.code,
  });

  res.json({
    success: true,
    message: 'Invitation revoked',
  });
});

const getInviteInfo = asyncHandler(async (req, res) => {
  const invite = await Invitation.findOne({ code: req.params.code, isRevoked: false })
    .populate('server', 'name description icon bannerColor category members')
    .populate('inviter', 'username displayName avatar');

  if (!invite || !invite.server) {
    throw new AppError('Invitation link is invalid or revoked', 404);
  }
  if (invite.expiresAt && invite.expiresAt < new Date()) {
    throw new AppError('This invitation has expired', 410);
  }
  if (invite.maxUses && invite.uses >= invite.maxUses) {
    throw new AppError('This invitation has reached its maximum uses', 410);
  }

  res.json({
    success: true,
    invite: {
      code: invite.code,
      expiresAt: invite.expiresAt,
      maxUses: invite.maxUses,
      uses: invite.uses,
      inviter: invite.inviter,
      server: {
        _id: invite.server._id,
        name: invite.server.name,
        description: invite.server.description,
        icon: invite.server.icon,
        bannerColor: invite.server.bannerColor,
        category: invite.server.category,
        memberCount: invite.server.members?.length || 0,
      },
    },
  });
});

const joinByInvite = asyncHandler(async (req, res) => {
  const invite = await Invitation.findOne({ code: req.params.code, isRevoked: false });
  if (!invite) throw new AppError('Invitation not found or revoked', 404);
  if (invite.expiresAt && invite.expiresAt < new Date()) {
    throw new AppError('Invitation has expired', 410);
  }
  if (invite.maxUses && invite.uses >= invite.maxUses) {
    throw new AppError('Invitation usage limit reached', 410);
  }

  const server = await Server.findById(invite.server);
  if (!server) throw new AppError('Server no longer exists', 404);

  const added = await addMemberToServer(server, req.user._id);
  if (added) {
    invite.uses += 1;
    await invite.save();
  }

  const populated = await Server.findById(server._id).populate('channels');

  res.json({
    success: true,
    message: `Joined ${server.name}`,
    server: populated,
  });
});

const kickMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (userId === req.server.owner.toString()) {
    throw new AppError('Cannot kick the server owner', 403);
  }
  if (userId === req.user._id.toString()) {
    throw new AppError('You cannot kick yourself', 400);
  }

  const targetPos = getHighestRolePosition(req.server, userId);
  if (!req.isServerOwner && req.highestRolePosition <= targetPos) {
    throw new AppError('You cannot kick a member with an equal or higher role', 403);
  }

  const exists = req.server.members.some((m) => m.user.toString() === userId);
  if (!exists) throw new AppError('Member not found in server', 404);

  req.server.members = req.server.members.filter((m) => m.user.toString() !== userId);
  await req.server.save();
  await User.findByIdAndUpdate(userId, { $pull: { servers: req.server._id } });

  const targetUser = await User.findById(userId).select('username');
  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'MEMBER_KICK',
    targetType: 'member',
    targetId: userId,
    targetLabel: targetUser?.username || userId,
    details: { reason: sanitizeText(req.body.reason || '') },
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:member_left', {
      serverId: req.server._id.toString(),
      userId,
    });
    io.to(`user:${userId}`).emit('server:kicked', {
      serverId: req.server._id.toString(),
      serverName: req.server.name,
    });
  }

  res.json({ success: true, message: 'Member kicked from server' });
});

const banMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (userId === req.server.owner.toString()) {
    throw new AppError('Cannot ban the server owner', 403);
  }
  if (userId === req.user._id.toString()) {
    throw new AppError('You cannot ban yourself', 400);
  }

  const targetPos = getHighestRolePosition(req.server, userId);
  if (!req.isServerOwner && req.highestRolePosition <= targetPos) {
    throw new AppError('You cannot ban a member with an equal or higher role', 403);
  }

  const reason = sanitizeText(req.body.reason || '');
  req.server.members = req.server.members.filter((m) => m.user.toString() !== userId);
  const alreadyBanned = req.server.bans.some((b) => b.user.toString() === userId);
  if (!alreadyBanned) {
    req.server.bans.push({
      user: userId,
      bannedBy: req.user._id,
      reason,
      bannedAt: new Date(),
    });
  }
  await req.server.save();
  await User.findByIdAndUpdate(userId, { $pull: { servers: req.server._id } });

  const targetUser = await User.findById(userId).select('username');
  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'MEMBER_BAN',
    targetType: 'member',
    targetId: userId,
    targetLabel: targetUser?.username || userId,
    details: { reason },
  });

  const io = getSocketIO();
  if (io) {
    io.to(`server:${req.server._id}`).emit('server:member_left', {
      serverId: req.server._id.toString(),
      userId,
    });
    io.to(`user:${userId}`).emit('server:banned', {
      serverId: req.server._id.toString(),
      serverName: req.server.name,
      reason,
    });
  }

  res.json({ success: true, message: 'Member banned from server' });
});

const unbanMember = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  req.server.bans = req.server.bans.filter((b) => b.user.toString() !== userId);
  await req.server.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'MEMBER_UNBAN',
    targetType: 'member',
    targetId: userId,
    targetLabel: userId,
  });

  res.json({ success: true, message: 'Member unbanned' });
});

const getRoles = asyncHandler(async (req, res) => {
  const roles = await Role.find({ server: req.server._id }).sort({ position: -1 });
  res.json({ success: true, roles });
});

const createRole = asyncHandler(async (req, res) => {
  const name = sanitizeText(req.body.name);
  if (!name) throw new AppError('Role name is required', 400);

  const color = /^#[0-9A-Fa-f]{6}$/.test(req.body.color || '')
    ? req.body.color
    : '#6366F1';
  const position = Math.min(Number(req.body.position || 20), 90);
  const permissions = {};
  for (const key of PERMISSION_KEYS) {
    permissions[key] = Boolean(req.body.permissions?.[key]);
  }

  const role = await Role.create({
    server: req.server._id,
    name,
    color,
    position,
    permissions,
  });

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'ROLE_CREATE',
    targetType: 'role',
    targetId: role._id,
    targetLabel: role.name,
  });

  res.status(201).json({ success: true, role });
});

const updateRole = asyncHandler(async (req, res) => {
  const role = await Role.findOne({ _id: req.params.roleId, server: req.server._id });
  if (!role) throw new AppError('Role not found', 404);
  if (role.name === 'Owner' && !req.isServerOwner) {
    throw new AppError('Cannot modify the Owner role', 403);
  }

  if (req.body.name !== undefined && !role.isSystem) {
    role.name = sanitizeText(req.body.name) || role.name;
  }
  if (req.body.color && /^#[0-9A-Fa-f]{6}$/.test(req.body.color)) {
    role.color = req.body.color;
  }
  if (typeof req.body.position === 'number' && !role.isSystem) {
    role.position = Math.max(1, Math.min(req.body.position, 90));
  }
  if (req.body.permissions && typeof req.body.permissions === 'object' && role.name !== 'Owner') {
    for (const key of PERMISSION_KEYS) {
      if (typeof req.body.permissions[key] === 'boolean') {
        role.permissions[key] = req.body.permissions[key];
      }
    }
  }

  await role.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'ROLE_UPDATE',
    targetType: 'role',
    targetId: role._id,
    targetLabel: role.name,
  });

  res.json({ success: true, role });
});

const deleteRole = asyncHandler(async (req, res) => {
  const role = await Role.findOne({ _id: req.params.roleId, server: req.server._id });
  if (!role) throw new AppError('Role not found', 404);
  if (role.isSystem) throw new AppError('System roles cannot be deleted', 400);

  await Server.updateOne(
    { _id: req.server._id },
    { $pull: { 'members.$[].roles': role._id } }
  );
  await role.deleteOne();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'ROLE_DELETE',
    targetType: 'role',
    targetId: role._id,
    targetLabel: role.name,
  });

  res.json({ success: true, message: 'Role deleted' });
});

const assignMemberRoles = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const { roleIds } = req.body;
  if (!Array.isArray(roleIds)) {
    throw new AppError('roleIds array is required', 400);
  }

  const member = req.server.members.find((m) => m.user.toString() === userId);
  if (!member) throw new AppError('Member not found', 404);

  if (userId === req.server.owner.toString() && !req.isServerOwner) {
    throw new AppError('Cannot modify roles of the server owner', 403);
  }

  const validRoles = await Role.find({
    _id: { $in: roleIds },
    server: req.server._id,
  });

  // Prevent non-owner from assigning Owner role
  const filteredRoleIds = validRoles
    .filter((r) => req.isServerOwner || r.name !== 'Owner')
    .map((r) => r._id);

  member.roles = filteredRoleIds;
  await req.server.save();

  await recordAuditLog({
    server: req.server._id,
    actor: req.user._id,
    action: 'MEMBER_ROLES_UPDATE',
    targetType: 'member',
    targetId: userId,
    targetLabel: userId,
    details: { roleCount: filteredRoleIds.length },
  });

  res.json({
    success: true,
    message: 'Member roles updated',
    roles: filteredRoleIds,
  });
});

const getAuditLogs = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 25)));

  const [logs, total] = await Promise.all([
    AuditLog.find({ server: req.server._id })
      .populate('actor', 'username displayName avatar')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AuditLog.countDocuments({ server: req.server._id }),
  ]);

  res.json({
    success: true,
    logs,
    pagination: { page, limit, total, pages: Math.ceil(total / limit) },
  });
});

module.exports = {
  createServer,
  getMyServers,
  discoverServers,
  getServerById,
  updateServer,
  uploadServerIcon,
  deleteServer,
  joinPublicServer,
  leaveServer,
  transferOwnership,
  createInvite,
  getServerInvites,
  revokeInvite,
  getInviteInfo,
  joinByInvite,
  kickMember,
  banMember,
  unbanMember,
  getRoles,
  createRole,
  updateRole,
  deleteRole,
  assignMemberRoles,
  getAuditLogs,
};
