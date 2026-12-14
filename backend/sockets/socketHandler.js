const { verifyToken, parseCookies, SESSION_COOKIE_NAME } = require('../middleware/auth');
const { connectDB } = require('../config/db');
const User = require('../models/User');
const Server = require('../models/Server');
const Channel = require('../models/Channel');
const Conversation = require('../models/Conversation');
const VoiceSession = require('../models/VoiceSession');
const BlockedUser = require('../models/BlockedUser');
const { createNotification, setSocketIO } = require('../services/notificationService');
const logger = require('../utils/logger');

const onlineSockets = new Map(); // userId -> Set<socketId>

async function cleanupSocketFromVoice(io, socket) {
  try {
    const activeSessions = await VoiceSession.find({
      status: 'active',
      'participants.socketId': socket.id,
    }).select('_id roomId server channel');

    for (const session of activeSessions) {
      const updated = await VoiceSession.findByIdAndUpdate(
        session._id,
        { $pull: { participants: { socketId: socket.id } } },
        { new: true }
      );
      if (!updated) continue;

      if (updated.participants.length === 0) {
        await VoiceSession.updateOne(
          { _id: updated._id, status: 'active', 'participants.0': { $exists: false } },
          { $set: { status: 'ended', endedAt: new Date() } }
        );
      }

      io.to(`voice:${updated.roomId}`).emit('voice:user_left', {
        roomId: updated.roomId,
        userId: socket.user._id.toString(),
        socketId: socket.id,
      });

      if (updated.server) {
        const populated = await VoiceSession.findById(updated._id).populate(
          'participants.user',
          'username displayName avatar status'
        );
        if (populated) {
          io.to(`server:${updated.server}`).emit('server:voice_updated', {
            serverId: updated.server.toString(),
            channelId: updated.channel?.toString() || null,
            session: populated,
          });
        }
      }
    }
  } catch (err) {
    logger.debug('Voice cleanup skipped:', err.message);
  }
}

function initSockets(io) {
  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      await connectDB();
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const rawToken =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '') ||
        cookies[SESSION_COOKIE_NAME];
      if (!rawToken) return next(new Error('Authentication required'));

      const decoded = verifyToken(rawToken);
      const user = await User.findById(decoded.id);
      if (!user) return next(new Error('User not found'));

      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    logger.debug(`Socket connected: ${socket.user.username} (${socket.id})`);

    if (!onlineSockets.has(userId)) {
      onlineSockets.set(userId, new Set());
    }
    onlineSockets.get(userId).add(socket.id);

    socket.join(`user:${userId}`);

    socket.on('server:join', async ({ serverId }) => {
      if (!serverId) return;
      const srv = await Server.findOne({
        _id: serverId,
        $or: [{ owner: userId }, { 'members.user': userId }],
      });
      if (srv) socket.join(`server:${serverId}`);
    });

    socket.on('channel:join', async ({ channelId }) => {
      if (!channelId) return;
      const ch = await Channel.findById(channelId);
      if (!ch) return;
      const srv = await Server.findOne({
        _id: ch.server,
        $or: [{ owner: userId }, { 'members.user': userId }],
      });
      if (srv) socket.join(`channel:${channelId}`);
    });

    socket.on('channel:leave', ({ channelId }) => {
      if (channelId) socket.leave(`channel:${channelId}`);
    });

    socket.on('conversation:join', async ({ conversationId }) => {
      if (!conversationId) return;
      const conv = await Conversation.findOne({
        _id: conversationId,
        participants: userId,
      });
      if (conv) socket.join(`conversation:${conversationId}`);
    });

    socket.on('conversation:leave', ({ conversationId }) => {
      if (conversationId) socket.leave(`conversation:${conversationId}`);
    });

    socket.on('typing:start', ({ channelId, conversationId }) => {
      const payload = {
        userId,
        username: socket.user.displayName || socket.user.username,
        channelId: channelId || null,
        conversationId: conversationId || null,
      };
      if (channelId) socket.to(`channel:${channelId}`).emit('typing:start', payload);
      if (conversationId) socket.to(`conversation:${conversationId}`).emit('typing:start', payload);
    });

    socket.on('typing:stop', ({ channelId, conversationId }) => {
      const payload = {
        userId,
        channelId: channelId || null,
        conversationId: conversationId || null,
      };
      if (channelId) socket.to(`channel:${channelId}`).emit('typing:stop', payload);
      if (conversationId) socket.to(`conversation:${conversationId}`).emit('typing:stop', payload);
    });

    // Voice & Video Rooms (WebRTC Mesh Signaling)
    socket.on(
      'voice:join',
      async ({
        roomId,
        roomType = 'channel_voice',
        serverId = null,
        channelId = null,
        conversationId = null,
        isMuted = false,
        isDeafened = false,
        isCameraOn = false,
      }) => {
        if (!roomId) return;
        try {
          // Leave any previous voice rooms for this socket
          await cleanupSocketFromVoice(io, socket);

          let session = await VoiceSession.findOne({ roomId, status: 'active' });
          if (!session) {
            session = await VoiceSession.create({
              roomId,
              roomType,
              server: serverId,
              channel: channelId,
              conversation: conversationId,
              startedBy: socket.user._id,
              participants: [],
              status: 'active',
            });
          }

          await VoiceSession.findByIdAndUpdate(session._id, {
            $pull: { participants: { user: socket.user._id } },
          });

          const populated = await VoiceSession.findByIdAndUpdate(
            session._id,
            {
              $push: {
                participants: {
                  user: socket.user._id,
                  socketId: socket.id,
                  isMuted,
                  isDeafened,
                  isCameraOn,
                  isScreenSharing: false,
                  joinedAt: new Date(),
                },
              },
            },
            { new: true }
          ).populate('participants.user', 'username displayName avatar status');

          if (!populated) return;

          socket.join(`voice:${roomId}`);

          // Send existing room participants to joining peer
          socket.emit('voice:participants', {
            roomId,
            participants: populated.participants,
          });

          // Notify peers in room so they can create offers or update UI
          socket.to(`voice:${roomId}`).emit('voice:user_joined', {
            roomId,
            participant: populated.participants.find((p) => p.user._id.toString() === userId),
          });

          if (serverId) {
            io.to(`server:${serverId}`).emit('server:voice_updated', {
              serverId,
              channelId,
              session: populated,
            });
          }
        } catch (err) {
          logger.error('voice:join error:', err.message);
        }
      }
    );

    socket.on('voice:leave', async ({ roomId }) => {
      if (!roomId) return;
      socket.leave(`voice:${roomId}`);
      await cleanupSocketFromVoice(io, socket);
    });

    socket.on(
      'voice:state',
      async ({ roomId, isMuted, isDeafened, isCameraOn, isScreenSharing }) => {
        if (!roomId) return;
        try {
          const updateSet = {};
          if (typeof isMuted === 'boolean') updateSet['participants.$.isMuted'] = isMuted;
          if (typeof isDeafened === 'boolean') updateSet['participants.$.isDeafened'] = isDeafened;
          if (typeof isCameraOn === 'boolean') updateSet['participants.$.isCameraOn'] = isCameraOn;
          if (typeof isScreenSharing === 'boolean') {
            updateSet['participants.$.isScreenSharing'] = isScreenSharing;
          }
          if (Object.keys(updateSet).length === 0) return;

          const populated = await VoiceSession.findOneAndUpdate(
            { roomId, status: 'active', 'participants.user': socket.user._id },
            { $set: updateSet },
            { new: true }
          ).populate('participants.user', 'username displayName avatar status');

          if (!populated) return;
          const participant = populated.participants.find((p) => p.user._id.toString() === userId);
          if (!participant) return;

          io.to(`voice:${roomId}`).emit('voice:state_changed', {
            roomId,
            userId,
            isMuted: participant.isMuted,
            isDeafened: participant.isDeafened,
            isCameraOn: participant.isCameraOn,
            isScreenSharing: participant.isScreenSharing,
          });

          if (populated.server) {
            io.to(`server:${populated.server}`).emit('server:voice_updated', {
              serverId: populated.server.toString(),
              channelId: populated.channel?.toString() || null,
              session: populated,
            });
          }
        } catch (err) {
          logger.error('voice:state error:', err.message);
        }
      }
    );

    // WebRTC SDP & ICE Signaling
    socket.on('webrtc:offer', ({ roomId, targetUserId, offer, iceRestart = false }) => {
      if (!targetUserId || !offer) return;
      io.to(`user:${targetUserId}`).emit('webrtc:offer', {
        roomId,
        fromUserId: userId,
        fromUser: socket.user.toPublicProfile(),
        offer,
        iceRestart: Boolean(iceRestart),
      });
    });

    socket.on('webrtc:answer', ({ roomId, targetUserId, answer }) => {
      if (!targetUserId || !answer) return;
      io.to(`user:${targetUserId}`).emit('webrtc:answer', {
        roomId,
        fromUserId: userId,
        answer,
      });
    });

    socket.on('webrtc:ice_candidate', ({ roomId, targetUserId, candidate }) => {
      if (!targetUserId || !candidate) return;
      io.to(`user:${targetUserId}`).emit('webrtc:ice_candidate', {
        roomId,
        fromUserId: userId,
        candidate,
      });
    });

    socket.on('webrtc:ice_restart_request', ({ roomId, targetUserId }) => {
      if (!targetUserId || !roomId) return;
      io.to(`user:${targetUserId}`).emit('webrtc:ice_restart_request', {
        roomId,
        fromUserId: userId,
      });
    });

    // Direct 1:1 / Conversation Call Signaling
    socket.on('call:initiate', async ({ targetUserId, conversationId, callType = 'voice', roomId }) => {
      if (!targetUserId || !roomId) return;
      const blocked = await BlockedUser.findOne({
        $or: [
          { blocker: userId, blocked: targetUserId },
          { blocker: targetUserId, blocked: userId },
        ],
      });
      if (blocked) {
        socket.emit('call:rejected', { roomId, reason: 'User unavailable' });
        return;
      }

      const payload = {
        roomId,
        conversationId,
        callType,
        caller: socket.user.toPublicProfile(),
      };

      io.to(`user:${targetUserId}`).emit('call:incoming', payload);

      await createNotification({
        recipient: targetUserId,
        sender: socket.user._id,
        type: 'incoming_call',
        title: `Incoming ${callType} call from ${socket.user.displayName || socket.user.username}`,
        body: 'Click to open conversation',
        link: conversationId ? `/app/dm/${conversationId}` : '/app',
        data: { roomId, conversationId, callType },
      });
    });

    socket.on('call:accept', ({ targetUserId, roomId, conversationId, callType }) => {
      if (!targetUserId) return;
      io.to(`user:${targetUserId}`).emit('call:accepted', {
        roomId,
        conversationId,
        callType,
        byUserId: userId,
        byUser: socket.user.toPublicProfile(),
      });
    });

    socket.on('call:reject', ({ targetUserId, roomId, reason = 'Declined' }) => {
      if (!targetUserId) return;
      io.to(`user:${targetUserId}`).emit('call:rejected', {
        roomId,
        byUserId: userId,
        reason,
      });
    });

    socket.on('call:end', ({ targetUserId, roomId }) => {
      if (targetUserId && targetUserId !== userId) {
        io.to(`user:${targetUserId}`).emit('call:ended', { roomId, byUserId: userId });
      }
      if (roomId) {
        socket.to(`voice:${roomId}`).emit('call:ended', { roomId, byUserId: userId });
      }
    });

    socket.on('disconnect', async () => {
      logger.debug(`Socket disconnected: ${socket.user.username} (${socket.id})`);
      try {
        await cleanupSocketFromVoice(io, socket);

        const userSet = onlineSockets.get(userId);
        if (userSet) {
          userSet.delete(socket.id);
          if (userSet.size === 0) {
            onlineSockets.delete(userId);
            await User.findByIdAndUpdate(userId, {
              status: 'offline',
              lastSeen: new Date(),
            });
            io.emit('user:status_changed', {
              userId,
              status: 'offline',
              lastSeen: new Date(),
            });
          }
        }
      } catch (err) {
        logger.debug('Disconnect cleanup error:', err.message);
      }
    });
    // Perform async room joins & presence update after listeners are attached
    (async () => {
      try {
        const userServers = await Server.find({
          $or: [{ owner: userId }, { 'members.user': userId }],
        }).select('_id');
        for (const srv of userServers) {
          socket.join(`server:${srv._id}`);
        }

        if (socket.user.status === 'offline') {
          socket.user.status = 'online';
        }
        socket.user.lastSeen = new Date();
        await socket.user.save({ validateBeforeSave: false });

        io.emit('user:status_changed', {
          userId,
          status:
            socket.user.privacySettings?.showOnlineStatus !== false
              ? socket.user.status
              : 'offline',
          customStatus: socket.user.customStatus,
          lastSeen: socket.user.lastSeen,
        });
      } catch (err) {
        logger.error('Socket init error:', err.message);
      }
    })();
  });
}

module.exports = { initSockets };
