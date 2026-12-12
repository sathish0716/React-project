const FriendRequest = require('../models/FriendRequest');
const Friendship = require('../models/Friendship');
const BlockedUser = require('../models/BlockedUser');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { createNotification, getSocketIO } = require('../services/notificationService');

function orderedPair(a, b) {
  return [a.toString(), b.toString()].sort();
}

const getFriendsOverview = asyncHandler(async (req, res) => {
  const uid = req.user._id;

  const [friendships, incomingRequests, outgoingRequests, blockedDocs] = await Promise.all([
    Friendship.find({ $or: [{ user1: uid }, { user2: uid }] })
      .populate('user1', 'username displayName avatar status customStatus lastSeen privacySettings')
      .populate('user2', 'username displayName avatar status customStatus lastSeen privacySettings'),
    FriendRequest.find({ recipient: uid, status: 'pending' })
      .populate('sender', 'username displayName avatar status customStatus')
      .sort({ createdAt: -1 }),
    FriendRequest.find({ sender: uid, status: 'pending' })
      .populate('recipient', 'username displayName avatar status customStatus')
      .sort({ createdAt: -1 }),
    BlockedUser.find({ blocker: uid })
      .populate('blocked', 'username displayName avatar')
      .sort({ createdAt: -1 }),
  ]);

  const friends = friendships
    .map((f) => {
      const friendDoc = f.user1._id.toString() === uid.toString() ? f.user2 : f.user1;
      if (!friendDoc) return null;
      return {
        friendshipId: f._id,
        since: f.createdAt,
        user: friendDoc.toPublicProfile(),
      };
    })
    .filter(Boolean);

  res.json({
    success: true,
    friends,
    incomingRequests,
    outgoingRequests,
    blockedUsers: blockedDocs,
  });
});

const sendFriendRequest = asyncHandler(async (req, res) => {
  const { recipientId, username } = req.body;
  let targetUser = null;

  if (recipientId) {
    targetUser = await User.findById(recipientId);
  } else if (username) {
    targetUser = await User.findOne({ usernameLower: username.trim().toLowerCase() });
  }

  if (!targetUser) throw new AppError('User not found', 404);
  if (targetUser._id.toString() === req.user._id.toString()) {
    throw new AppError('You cannot send a friend request to yourself', 400);
  }

  const blocked = await BlockedUser.findOne({
    $or: [
      { blocker: req.user._id, blocked: targetUser._id },
      { blocker: targetUser._id, blocked: req.user._id },
    ],
  });
  if (blocked) throw new AppError('Cannot send friend request to this user', 403);

  const [u1, u2] = orderedPair(req.user._id, targetUser._id);
  const existingFriend = await Friendship.findOne({ user1: u1, user2: u2 });
  if (existingFriend) throw new AppError('You are already friends with this user', 409);

  // If the other user already sent us a pending request, accept it automatically
  const reverseRequest = await FriendRequest.findOne({
    sender: targetUser._id,
    recipient: req.user._id,
    status: 'pending',
  });
  if (reverseRequest) {
    reverseRequest.status = 'accepted';
    await reverseRequest.save();
    await Friendship.create({ user1: u1, user2: u2, initiatedBy: targetUser._id });
    return res.json({
      success: true,
      message: `You are now friends with ${targetUser.username}!`,
      autoAccepted: true,
    });
  }

  const existingPending = await FriendRequest.findOne({
    sender: req.user._id,
    recipient: targetUser._id,
    status: 'pending',
  });
  if (existingPending) throw new AppError('Friend request already sent', 409);

  const request = await FriendRequest.create({
    sender: req.user._id,
    recipient: targetUser._id,
    status: 'pending',
  });

  const populated = await FriendRequest.findById(request._id)
    .populate('sender', 'username displayName avatar status')
    .populate('recipient', 'username displayName avatar status');

  await createNotification({
    recipient: targetUser._id,
    sender: req.user._id,
    type: 'friend_request',
    title: `${req.user.displayName || req.user.username} sent you a friend request`,
    body: 'Accept or decline in your Friends tab',
    link: '/app/friends',
    data: { requestId: request._id.toString() },
  });

  const io = getSocketIO();
  if (io) {
    io.to(`user:${targetUser._id}`).emit('friend:request_received', populated);
  }

  res.status(201).json({
    success: true,
    message: 'Friend request sent',
    request: populated,
  });
});

const acceptFriendRequest = asyncHandler(async (req, res) => {
  const request = await FriendRequest.findById(req.params.requestId);
  if (!request || request.status !== 'pending') {
    throw new AppError('Pending friend request not found', 404);
  }
  if (request.recipient.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to accept this request', 403);
  }

  request.status = 'accepted';
  await request.save();

  const [u1, u2] = orderedPair(request.sender, request.recipient);
  const existing = await Friendship.findOne({ user1: u1, user2: u2 });
  if (!existing) {
    await Friendship.create({ user1: u1, user2: u2, initiatedBy: request.sender });
  }

  await createNotification({
    recipient: request.sender,
    sender: req.user._id,
    type: 'friend_accepted',
    title: `${req.user.displayName || req.user.username} accepted your friend request`,
    body: 'You can now start chatting!',
    link: '/app/friends',
  });

  const io = getSocketIO();
  if (io) {
    io.to(`user:${request.sender}`).emit('friend:updated', { type: 'accepted' });
    io.to(`user:${request.recipient}`).emit('friend:updated', { type: 'accepted' });
  }

  res.json({ success: true, message: 'Friend request accepted' });
});

const rejectFriendRequest = asyncHandler(async (req, res) => {
  const request = await FriendRequest.findById(req.params.requestId);
  if (!request || request.status !== 'pending') {
    throw new AppError('Pending friend request not found', 404);
  }
  if (request.recipient.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to reject this request', 403);
  }

  request.status = 'rejected';
  await request.save();

  res.json({ success: true, message: 'Friend request declined' });
});

const cancelFriendRequest = asyncHandler(async (req, res) => {
  const request = await FriendRequest.findById(req.params.requestId);
  if (!request || request.status !== 'pending') {
    throw new AppError('Pending friend request not found', 404);
  }
  if (request.sender.toString() !== req.user._id.toString()) {
    throw new AppError('Not authorized to cancel this request', 403);
  }

  request.status = 'cancelled';
  await request.save();

  res.json({ success: true, message: 'Friend request cancelled' });
});

const removeFriend = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  const [u1, u2] = orderedPair(req.user._id, userId);
  const deleted = await Friendship.findOneAndDelete({ user1: u1, user2: u2 });
  if (!deleted) throw new AppError('Friendship not found', 404);

  const io = getSocketIO();
  if (io) {
    io.to(`user:${userId}`).emit('friend:updated', { type: 'removed' });
  }

  res.json({ success: true, message: 'Friend removed' });
});

const blockUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  if (userId === req.user._id.toString()) {
    throw new AppError('You cannot block yourself', 400);
  }

  const target = await User.findById(userId);
  if (!target) throw new AppError('User not found', 404);

  await BlockedUser.findOneAndUpdate(
    { blocker: req.user._id, blocked: userId },
    { blocker: req.user._id, blocked: userId, reason: req.body.reason || '' },
    { upsert: true, new: true }
  );

  // Remove any friendship and cancel pending requests
  const [u1, u2] = orderedPair(req.user._id, userId);
  await Promise.all([
    Friendship.findOneAndDelete({ user1: u1, user2: u2 }),
    FriendRequest.updateMany(
      {
        $or: [
          { sender: req.user._id, recipient: userId, status: 'pending' },
          { sender: userId, recipient: req.user._id, status: 'pending' },
        ],
      },
      { status: 'cancelled' }
    ),
  ]);

  res.json({ success: true, message: `Blocked ${target.username}` });
});

const unblockUser = asyncHandler(async (req, res) => {
  const { userId } = req.params;
  await BlockedUser.findOneAndDelete({ blocker: req.user._id, blocked: userId });
  res.json({ success: true, message: 'User unblocked' });
});

module.exports = {
  getFriendsOverview,
  sendFriendRequest,
  acceptFriendRequest,
  rejectFriendRequest,
  cancelFriendRequest,
  removeFriend,
  blockUser,
  unblockUser,
};
