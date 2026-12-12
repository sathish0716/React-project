const mongoose = require('mongoose');
const Message = require('../models/Message');
const Channel = require('../models/Channel');
const Conversation = require('../models/Conversation');
const Server = require('../models/Server');
const User = require('../models/User');
const Friendship = require('../models/Friendship');
const BlockedUser = require('../models/BlockedUser');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { sanitizeMessageContent, sanitizeText } = require('../utils/sanitize');
const { computeMemberPermissions } = require('../utils/permissions');
const { uploadBuffer } = require('../services/storageService');
const { createNotification, getSocketIO } = require('../services/notificationService');
const { recordAuditLog } = require('../services/auditService');

async function populateMessageQuery(query) {
  return query
    .populate('sender', 'username displayName avatar status customStatus')
    .populate({
      path: 'replyTo',
      select: 'content sender attachments isDeleted createdAt',
      populate: { path: 'sender', select: 'username displayName avatar' },
    })
    .populate('mentions', 'username displayName');
}

async function extractMentions(content) {
  if (!content) return [];
  const matches = content.match(/@([a-zA-Z0-9_.-]{3,32})/g);
  if (!matches) return [];
  const usernames = [...new Set(matches.map((m) => m.slice(1).toLowerCase()))];
  const users = await User.find({ usernameLower: { $in: usernames } }).select('_id username');
  return users;
}

const getConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({
    participants: req.user._id,
  })
    .populate('participants', 'username displayName avatar status customStatus lastSeen')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: 'username displayName avatar' },
    })
    .sort({ lastMessageAt: -1 });

  res.json({
    success: true,
    conversations,
  });
});

const createOrGetDM = asyncHandler(async (req, res) => {
  const { targetUserId } = req.body;
  if (!targetUserId || !mongoose.Types.ObjectId.isValid(targetUserId)) {
    throw new AppError('Valid targetUserId is required', 400);
  }
  if (targetUserId === req.user._id.toString()) {
    throw new AppError('Cannot start a direct message with yourself', 400);
  }

  const targetUser = await User.findById(targetUserId);
  if (!targetUser) throw new AppError('User not found', 404);

  const blocked = await BlockedUser.findOne({
    $or: [
      { blocker: req.user._id, blocked: targetUserId },
      { blocker: targetUserId, blocked: req.user._id },
    ],
  });
  if (blocked) {
    throw new AppError('Cannot message this user due to block settings', 403);
  }

  if (targetUser.privacySettings?.allowDMsFromNonFriends === false) {
    const [u1, u2] = [req.user._id.toString(), targetUserId.toString()].sort();
    const isFriend = await Friendship.findOne({ user1: u1, user2: u2 });
    if (!isFriend) {
      throw new AppError('This user only accepts direct messages from friends', 403);
    }
  }

  const dmKey = [req.user._id.toString(), targetUserId.toString()].sort().join(':');
  let conversation = await Conversation.findOne({ dmKey })
    .populate('participants', 'username displayName avatar status customStatus lastSeen')
    .populate('lastMessage');

  if (!conversation) {
    conversation = await Conversation.create({
      type: 'dm',
      participants: [req.user._id, targetUserId],
      dmKey,
      unreadCounts: {
        [req.user._id.toString()]: 0,
        [targetUserId.toString()]: 0,
      },
    });
    conversation = await Conversation.findById(conversation._id).populate(
      'participants',
      'username displayName avatar status customStatus lastSeen'
    );
  }

  res.json({
    success: true,
    conversation,
  });
});

const createGroupDM = asyncHandler(async (req, res) => {
  const name = sanitizeText(req.body.name || '');
  const participantIds = Array.isArray(req.body.participantIds) ? req.body.participantIds : [];

  const uniqueIds = [
    ...new Set([req.user._id.toString(), ...participantIds.map((id) => id.toString())]),
  ].filter((id) => mongoose.Types.ObjectId.isValid(id));

  if (uniqueIds.length < 3) {
    throw new AppError('Group chat requires at least 3 participants including you', 400);
  }

  const unreadCounts = {};
  for (const id of uniqueIds) unreadCounts[id] = 0;

  const created = await Conversation.create({
    type: 'group',
    name: name || 'Group Chat',
    participants: uniqueIds,
    owner: req.user._id,
    unreadCounts,
  });

  const conversation = await Conversation.findById(created._id).populate(
    'participants',
    'username displayName avatar status customStatus lastSeen'
  );

  const io = getSocketIO();
  if (io) {
    for (const pid of uniqueIds) {
      io.to(`user:${pid}`).emit('conversation:created', conversation);
    }
  }

  res.status(201).json({
    success: true,
    conversation,
  });
});

const getChannelMessages = asyncHandler(async (req, res) => {
  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 30)));
  const before = req.query.before ? new Date(req.query.before) : null;

  const filter = { channel: req.channel._id, isDeleted: false };
  if (before && !Number.isNaN(before.getTime())) {
    filter.createdAt = { $lt: before };
  }

  const messages = await populateMessageQuery(
    Message.find(filter).sort({ createdAt: -1 }).limit(limit + 1)
  );

  const hasMore = messages.length > limit;
  const trimmed = hasMore ? messages.slice(0, limit) : messages;

  res.json({
    success: true,
    messages: trimmed.reverse(),
    hasMore,
  });
});

const getConversationMessages = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.conversationId);
  if (!conversation) throw new AppError('Conversation not found', 404);

  const isParticipant = conversation.participants.some(
    (p) => p.toString() === req.user._id.toString()
  );
  if (!isParticipant) throw new AppError('Access denied to this conversation', 403);

  const limit = Math.min(50, Math.max(1, Number(req.query.limit || 30)));
  const before = req.query.before ? new Date(req.query.before) : null;

  const filter = { conversation: conversation._id, isDeleted: false };
  if (before && !Number.isNaN(before.getTime())) {
    filter.createdAt = { $lt: before };
  }

  const messages = await populateMessageQuery(
    Message.find(filter).sort({ createdAt: -1 }).limit(limit + 1)
  );

  const hasMore = messages.length > limit;
  const trimmed = hasMore ? messages.slice(0, limit) : messages;

  res.json({
    success: true,
    messages: trimmed.reverse(),
    hasMore,
  });
});

const sendChannelMessage = asyncHandler(async (req, res) => {
  if (!req.isServerOwner && !req.permissions?.sendMessages) {
    throw new AppError('You do not have permission to send messages here', 403);
  }

  const content = sanitizeMessageContent(req.body.content || '');
  const files = req.files || [];

  if (!content && files.length === 0) {
    throw new AppError('Message cannot be empty', 400);
  }

  const attachments = [];
  for (const file of files) {
    const uploaded = await uploadBuffer(file, `connectx/channels/${req.channel._id}`);
    attachments.push(uploaded);
  }

  const mentionedUsers = await extractMentions(content);

  const message = await Message.create({
    sender: req.user._id,
    channel: req.channel._id,
    server: req.server._id,
    content,
    attachments,
    replyTo: req.body.replyTo || null,
    mentions: mentionedUsers.map((u) => u._id),
    deliveredTo: [req.user._id],
    readBy: [{ user: req.user._id, readAt: new Date() }],
  });

  const populated = await populateMessageQuery(Message.findById(message._id));

  const io = getSocketIO();
  if (io) {
    io.to(`channel:${req.channel._id}`).emit('message:new', populated);
    io.to(`server:${req.server._id}`).emit('channel:activity', {
      serverId: req.server._id.toString(),
      channelId: req.channel._id.toString(),
      senderId: req.user._id.toString(),
    });
  }

  for (const mentioned of mentionedUsers) {
    if (mentioned._id.toString() !== req.user._id.toString()) {
      await createNotification({
        recipient: mentioned._id,
        sender: req.user._id,
        type: 'mention',
        title: `${req.user.displayName || req.user.username} mentioned you in #${req.channel.name}`,
        body: content.slice(0, 140),
        link: `/app/servers/${req.server._id}/channels/${req.channel._id}`,
        data: {
          serverId: req.server._id.toString(),
          channelId: req.channel._id.toString(),
          messageId: message._id.toString(),
        },
      });
    }
  }

  res.status(201).json({
    success: true,
    message: populated,
  });
});

const sendConversationMessage = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.conversationId);
  if (!conversation) throw new AppError('Conversation not found', 404);

  const uid = req.user._id.toString();
  const isParticipant = conversation.participants.some((p) => p.toString() === uid);
  if (!isParticipant) throw new AppError('Access denied to this conversation', 403);

  // Check block on 1:1 DM
  if (conversation.type === 'dm') {
    const otherId = conversation.participants.find((p) => p.toString() !== uid);
    if (otherId) {
      const blocked = await BlockedUser.findOne({
        $or: [
          { blocker: req.user._id, blocked: otherId },
          { blocker: otherId, blocked: req.user._id },
        ],
      });
      if (blocked) throw new AppError('Messaging blocked between users', 403);
    }
  }

  const content = sanitizeMessageContent(req.body.content || '');
  const files = req.files || [];
  if (!content && files.length === 0) {
    throw new AppError('Message cannot be empty', 400);
  }

  const attachments = [];
  for (const file of files) {
    const uploaded = await uploadBuffer(file, `connectx/dms/${conversation._id}`);
    attachments.push(uploaded);
  }

  const mentionedUsers = await extractMentions(content);

  const message = await Message.create({
    sender: req.user._id,
    conversation: conversation._id,
    content,
    attachments,
    replyTo: req.body.replyTo || null,
    mentions: mentionedUsers.map((u) => u._id),
    deliveredTo: [req.user._id],
    readBy: [{ user: req.user._id, readAt: new Date() }],
  });

  conversation.lastMessage = message._id;
  conversation.lastMessageAt = new Date();
  for (const pid of conversation.participants) {
    const key = pid.toString();
    if (key !== uid) {
      const prev = conversation.unreadCounts.get(key) || 0;
      conversation.unreadCounts.set(key, prev + 1);
    }
  }
  await conversation.save();

  const populated = await populateMessageQuery(Message.findById(message._id));

  const io = getSocketIO();
  if (io) {
    io.to(`conversation:${conversation._id}`).emit('message:new', populated);
    for (const pid of conversation.participants) {
      const key = pid.toString();
      io.to(`user:${key}`).emit('conversation:updated', {
        conversationId: conversation._id.toString(),
        lastMessage: populated,
        unreadCount: conversation.unreadCounts.get(key) || 0,
      });
    }
  }

  for (const pid of conversation.participants) {
    if (pid.toString() !== uid) {
      await createNotification({
        recipient: pid,
        sender: req.user._id,
        type: 'new_message',
        title:
          conversation.type === 'group'
            ? `${req.user.displayName || req.user.username} in ${conversation.name}`
            : `New message from ${req.user.displayName || req.user.username}`,
        body: content ? content.slice(0, 140) : 'Sent an attachment',
        link: `/app/dm/${conversation._id}`,
        data: { conversationId: conversation._id.toString(), messageId: message._id.toString() },
      });
    }
  }

  res.status(201).json({
    success: true,
    message: populated,
  });
});

const editMessage = asyncHandler(async (req, res) => {
  const message = await Message.findById(req.params.messageId);
  if (!message || message.isDeleted) throw new AppError('Message not found', 404);

  if (message.sender.toString() !== req.user._id.toString()) {
    throw new AppError('You can only edit your own messages', 403);
  }

  const content = sanitizeMessageContent(req.body.content || '');
  if (!content) throw new AppError('Edited message cannot be empty', 400);

  message.content = content;
  message.isEdited = true;
  message.editedAt = new Date();
  await message.save();

  const populated = await populateMessageQuery(Message.findById(message._id));

  const io = getSocketIO();
  if (io) {
    const room = message.channel
      ? `channel:${message.channel}`
      : `conversation:${message.conversation}`;
    io.to(room).emit('message:updated', populated);
  }

  res.json({ success: true, message: populated });
});

const deleteMessage = asyncHandler(async (req, res) => {
  const message = await Message.findById(req.params.messageId);
  if (!message || message.isDeleted) throw new AppError('Message not found', 404);

  const isSender = message.sender.toString() === req.user._id.toString();
  let canModerate = false;

  if (!isSender && message.server) {
    const server = await Server.findById(message.server).populate('members.roles');
    if (server) {
      const perms = computeMemberPermissions(server, req.user._id);
      canModerate = server.owner.toString() === req.user._id.toString() || perms.manageMessages;
    }
  }

  if (!isSender && !canModerate) {
    throw new AppError('You do not have permission to delete this message', 403);
  }

  message.isDeleted = true;
  message.deletedAt = new Date();
  await message.save();

  if (!isSender && message.server) {
    await recordAuditLog({
      server: message.server,
      actor: req.user._id,
      action: 'MESSAGE_DELETE',
      targetType: 'message',
      targetId: message._id,
      targetLabel: message.content?.slice(0, 60) || 'Attachment',
    });
  }

  const io = getSocketIO();
  if (io) {
    const room = message.channel
      ? `channel:${message.channel}`
      : `conversation:${message.conversation}`;
    io.to(room).emit('message:deleted', {
      messageId: message._id.toString(),
      channelId: message.channel?.toString() || null,
      conversationId: message.conversation?.toString() || null,
    });
  }

  res.json({ success: true, message: 'Message deleted' });
});

const togglePinMessage = asyncHandler(async (req, res) => {
  const message = await Message.findById(req.params.messageId);
  if (!message || message.isDeleted) throw new AppError('Message not found', 404);

  if (message.server) {
    const server = await Server.findById(message.server).populate('members.roles');
    const perms = computeMemberPermissions(server, req.user._id);
    if (server.owner.toString() !== req.user._id.toString() && !perms.manageMessages) {
      throw new AppError('Missing permission to pin messages', 403);
    }
  } else if (message.conversation) {
    const conv = await Conversation.findById(message.conversation);
    const isPart = conv?.participants.some((p) => p.toString() === req.user._id.toString());
    if (!isPart) throw new AppError('Access denied', 403);
  }

  message.isPinned = !message.isPinned;
  await message.save();

  if (message.channel) {
    const op = message.isPinned
      ? { $addToSet: { pinnedMessages: message._id } }
      : { $pull: { pinnedMessages: message._id } };
    await Channel.findByIdAndUpdate(message.channel, op);
  }

  const populated = await populateMessageQuery(Message.findById(message._id));
  const io = getSocketIO();
  if (io) {
    const room = message.channel
      ? `channel:${message.channel}`
      : `conversation:${message.conversation}`;
    io.to(room).emit('message:updated', populated);
  }

  res.json({ success: true, message: populated });
});

const toggleReaction = asyncHandler(async (req, res) => {
  const emoji = sanitizeText(req.body.emoji || '');
  if (!emoji || emoji.length > 16) throw new AppError('Valid emoji is required', 400);

  const message = await Message.findById(req.params.messageId);
  if (!message || message.isDeleted) throw new AppError('Message not found', 404);

  const uid = req.user._id.toString();
  const existing = message.reactions.find((r) => r.emoji === emoji);

  if (existing) {
    const idx = existing.users.findIndex((u) => u.toString() === uid);
    if (idx > -1) {
      existing.users.splice(idx, 1);
      if (existing.users.length === 0) {
        message.reactions = message.reactions.filter((r) => r.emoji !== emoji);
      }
    } else {
      existing.users.push(req.user._id);
    }
  } else {
    message.reactions.push({ emoji, users: [req.user._id] });
  }

  await message.save();
  const populated = await populateMessageQuery(Message.findById(message._id));

  const io = getSocketIO();
  if (io) {
    const room = message.channel
      ? `channel:${message.channel}`
      : `conversation:${message.conversation}`;
    io.to(room).emit('message:updated', populated);
  }

  res.json({ success: true, message: populated });
});

const markConversationRead = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findById(req.params.conversationId);
  if (!conversation) throw new AppError('Conversation not found', 404);

  const uid = req.user._id.toString();
  if (!conversation.participants.some((p) => p.toString() === uid)) {
    throw new AppError('Access denied', 403);
  }

  conversation.unreadCounts.set(uid, 0);
  await conversation.save();

  await Message.updateMany(
    {
      conversation: conversation._id,
      sender: { $ne: req.user._id },
      'readBy.user': { $ne: req.user._id },
    },
    { $push: { readBy: { user: req.user._id, readAt: new Date() } } }
  );

  const io = getSocketIO();
  if (io) {
    io.to(`conversation:${conversation._id}`).emit('message:read', {
      conversationId: conversation._id.toString(),
      userId: uid,
      readAt: new Date(),
    });
  }

  res.json({ success: true });
});

const searchMessages = asyncHandler(async (req, res) => {
  const q = sanitizeText(req.query.q || '');
  if (!q) return res.json({ success: true, messages: [] });

  const { channelId, conversationId, serverId } = req.query;
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const filter = { isDeleted: false, content: regex };

  if (channelId) {
    const channel = await Channel.findById(channelId);
    if (!channel) throw new AppError('Channel not found', 404);
    const server = await Server.findById(channel.server);
    const isMember = server?.members.some((m) => m.user.toString() === req.user._id.toString());
    if (!isMember && server?.owner.toString() !== req.user._id.toString()) {
      throw new AppError('Access denied', 403);
    }
    filter.channel = channelId;
  } else if (serverId) {
    const server = await Server.findById(serverId);
    const isMember = server?.members.some((m) => m.user.toString() === req.user._id.toString());
    if (!isMember && server?.owner.toString() !== req.user._id.toString()) {
      throw new AppError('Access denied', 403);
    }
    filter.server = serverId;
  } else if (conversationId) {
    const conv = await Conversation.findById(conversationId);
    if (!conv || !conv.participants.some((p) => p.toString() === req.user._id.toString())) {
      throw new AppError('Access denied', 403);
    }
    filter.conversation = conversationId;
  } else {
    throw new AppError('Specify channelId, serverId, or conversationId to search', 400);
  }

  const messages = await populateMessageQuery(
    Message.find(filter).sort({ createdAt: -1 }).limit(30)
  );

  res.json({ success: true, messages });
});

module.exports = {
  getConversations,
  createOrGetDM,
  createGroupDM,
  getChannelMessages,
  getConversationMessages,
  sendChannelMessage,
  sendConversationMessage,
  editMessage,
  deleteMessage,
  togglePinMessage,
  toggleReaction,
  markConversationRead,
  searchMessages,
};
