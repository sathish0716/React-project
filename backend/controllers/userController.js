const User = require('../models/User');
const BlockedUser = require('../models/BlockedUser');
const Friendship = require('../models/Friendship');
const FriendRequest = require('../models/FriendRequest');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { sanitizeText } = require('../utils/sanitize');
const { uploadBuffer, deleteStoredFile } = require('../services/storageService');
const { formatSelfUser } = require('./authController');
const { getSocketIO } = require('../services/notificationService');

const updateProfile = asyncHandler(async (req, res) => {
  const user = req.user;
  const { username, displayName, email, bio, customStatus, bannerColor, status } = req.body;

  if (username !== undefined) {
    const cleaned = sanitizeText(username);
    if (cleaned.length < 3 || cleaned.length > 32) {
      throw new AppError('Username must be 3 to 32 characters', 400);
    }
    if (!/^[a-zA-Z0-9_.-]+$/.test(cleaned)) {
      throw new AppError('Username may only contain letters, numbers, _, ., -', 400);
    }
    const existing = await User.findOne({
      usernameLower: cleaned.toLowerCase(),
      _id: { $ne: user._id },
    });
    if (existing) throw new AppError('Username already in use', 409);
    user.username = cleaned;
  }

  if (email !== undefined) {
    const cleanedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({
      email: cleanedEmail,
      _id: { $ne: user._id },
    });
    if (existing) throw new AppError('Email already in use', 409);
    if (cleanedEmail !== user.email) {
      user.email = cleanedEmail;
      user.isEmailVerified = false;
    }
  }

  if (displayName !== undefined) user.displayName = sanitizeText(displayName) || user.username;
  if (bio !== undefined) user.bio = sanitizeText(bio).slice(0, 300);
  if (customStatus !== undefined) user.customStatus = sanitizeText(customStatus).slice(0, 100);
  if (bannerColor !== undefined && /^#[0-9A-Fa-f]{6}$/.test(bannerColor)) {
    user.bannerColor = bannerColor;
  }
  if (status !== undefined && ['online', 'idle', 'dnd', 'offline'].includes(status)) {
    user.status = status;
    user.lastSeen = new Date();
  }

  await user.save();

  const io = getSocketIO();
  if (io) {
    io.emit('user:status_changed', {
      userId: user._id.toString(),
      status: user.privacySettings?.showOnlineStatus !== false ? user.status : 'offline',
      customStatus: user.customStatus,
      lastSeen: user.lastSeen,
    });
  }

  res.json({
    success: true,
    message: 'Profile updated',
    user: formatSelfUser(user),
  });
});

const uploadAvatar = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new AppError('Please choose an image file to upload', 400);
  }
  if (!req.file.mimetype.startsWith('image/')) {
    throw new AppError('Avatar must be an image file', 400);
  }

  const previousPublicId = req.user.avatarPublicId;
  const uploaded = await uploadBuffer(req.file, 'connectx/avatars');

  req.user.avatar = uploaded.url;
  req.user.avatarPublicId = uploaded.publicId;
  await req.user.save({ validateBeforeSave: false });

  if (previousPublicId) {
    await deleteStoredFile(previousPublicId, 'image');
  }

  res.json({
    success: true,
    message: 'Avatar updated',
    avatar: uploaded.url,
    user: formatSelfUser(req.user),
  });
});

const updateSettings = asyncHandler(async (req, res) => {
  const { privacySettings, notificationSettings, appearanceSettings } = req.body;

  if (privacySettings && typeof privacySettings === 'object') {
    req.user.privacySettings = {
      ...req.user.privacySettings?.toObject?.(),
      ...req.user.privacySettings,
      ...(typeof privacySettings.allowDMsFromNonFriends === 'boolean'
        ? { allowDMsFromNonFriends: privacySettings.allowDMsFromNonFriends }
        : {}),
      ...(typeof privacySettings.showOnlineStatus === 'boolean'
        ? { showOnlineStatus: privacySettings.showOnlineStatus }
        : {}),
      ...(typeof privacySettings.showLastSeen === 'boolean'
        ? { showLastSeen: privacySettings.showLastSeen }
        : {}),
    };
  }

  if (notificationSettings && typeof notificationSettings === 'object') {
    const keys = [
      'soundEnabled',
      'desktopNotifications',
      'dmNotifications',
      'mentionNotifications',
      'callNotifications',
    ];
    for (const key of keys) {
      if (typeof notificationSettings[key] === 'boolean') {
        req.user.notificationSettings[key] = notificationSettings[key];
      }
    }
  }

  if (appearanceSettings && typeof appearanceSettings === 'object') {
    if (['dark', 'midnight', 'light'].includes(appearanceSettings.theme)) {
      req.user.appearanceSettings.theme = appearanceSettings.theme;
    }
    if (typeof appearanceSettings.compactMode === 'boolean') {
      req.user.appearanceSettings.compactMode = appearanceSettings.compactMode;
    }
    if (['sm', 'md', 'lg'].includes(appearanceSettings.fontSize)) {
      req.user.appearanceSettings.fontSize = appearanceSettings.fontSize;
    }
  }

  await req.user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Settings saved',
    user: formatSelfUser(req.user),
  });
});

const searchUsers = asyncHandler(async (req, res) => {
  const q = sanitizeText(req.query.q || '');
  const blocks = await BlockedUser.find({
    $or: [{ blocker: req.user._id }, { blocked: req.user._id }],
  });
  const excludedIds = new Set([req.user._id.toString()]);
  for (const b of blocks) {
    excludedIds.add(b.blocker.toString());
    excludedIds.add(b.blocked.toString());
  }

  const filter = {
    _id: { $nin: Array.from(excludedIds) },
  };
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ username: regex }, { displayName: regex }];
  }

  const users = await User.find(filter)
    .sort({ status: 1, lastSeen: -1 })
    .limit(25);

  res.json({
    success: true,
    users: users.map((u) => u.toPublicProfile()),
  });
});

const getRecentlyActive = asyncHandler(async (req, res) => {
  const blocks = await BlockedUser.find({
    $or: [{ blocker: req.user._id }, { blocked: req.user._id }],
  });
  const excludedIds = new Set([req.user._id.toString()]);
  for (const b of blocks) {
    excludedIds.add(b.blocker.toString());
    excludedIds.add(b.blocked.toString());
  }

  const users = await User.find({ _id: { $nin: Array.from(excludedIds) } })
    .sort({ lastSeen: -1 })
    .limit(12);

  res.json({
    success: true,
    users: users.map((u) => u.toPublicProfile()),
  });
});

const getUserProfile = asyncHandler(async (req, res) => {
  const target = await User.findById(req.params.userId);
  if (!target) throw new AppError('User not found', 404);

  const [u1, u2] = [req.user._id.toString(), target._id.toString()].sort();
  const [friendship, pendingReq, blocked] = await Promise.all([
    Friendship.findOne({ user1: u1, user2: u2 }),
    FriendRequest.findOne({
      $or: [
        { sender: req.user._id, recipient: target._id, status: 'pending' },
        { sender: target._id, recipient: req.user._id, status: 'pending' },
      ],
    }),
    BlockedUser.findOne({ blocker: req.user._id, blocked: target._id }),
  ]);

  res.json({
    success: true,
    user: target.toPublicProfile(),
    relationship: {
      isFriend: Boolean(friendship),
      isBlocked: Boolean(blocked),
      pendingRequest: pendingReq
        ? {
            _id: pendingReq._id,
            direction:
              pendingReq.sender.toString() === req.user._id.toString()
                ? 'outgoing'
                : 'incoming',
          }
        : null,
    },
  });
});

module.exports = {
  updateProfile,
  uploadAvatar,
  updateSettings,
  searchUsers,
  getRecentlyActive,
  getUserProfile,
};
