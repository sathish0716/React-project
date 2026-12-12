const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      trim: true,
      minlength: [3, 'Username must be at least 3 characters'],
      maxlength: [32, 'Username cannot exceed 32 characters'],
      match: [/^[a-zA-Z0-9_.-]+$/, 'Username may only contain letters, numbers, _, ., -'],
    },
    usernameLower: {
      type: String,
      unique: true,
      index: true,
    },
    displayName: {
      type: String,
      trim: true,
      maxlength: 48,
      default: '',
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters'],
      select: false,
    },
    avatar: {
      type: String,
      default: '',
    },
    avatarPublicId: {
      type: String,
      default: '',
    },
    bannerColor: {
      type: String,
      default: '#5865F2',
    },
    bio: {
      type: String,
      maxlength: 300,
      default: '',
    },
    status: {
      type: String,
      enum: ['online', 'idle', 'dnd', 'offline'],
      default: 'offline',
    },
    customStatus: {
      type: String,
      maxlength: 100,
      default: '',
    },
    lastSeen: {
      type: Date,
      default: Date.now,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationToken: {
      type: String,
      select: false,
    },
    emailVerificationExpires: {
      type: Date,
      select: false,
    },
    passwordResetToken: {
      type: String,
      select: false,
    },
    passwordResetExpires: {
      type: Date,
      select: false,
    },
    servers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Server',
      },
    ],
    privacySettings: {
      allowDMsFromNonFriends: { type: Boolean, default: true },
      showOnlineStatus: { type: Boolean, default: true },
      showLastSeen: { type: Boolean, default: true },
    },
    notificationSettings: {
      soundEnabled: { type: Boolean, default: true },
      desktopNotifications: { type: Boolean, default: true },
      dmNotifications: { type: Boolean, default: true },
      mentionNotifications: { type: Boolean, default: true },
      callNotifications: { type: Boolean, default: true },
    },
    appearanceSettings: {
      theme: { type: String, enum: ['dark', 'midnight', 'light'], default: 'dark' },
      compactMode: { type: Boolean, default: false },
      fontSize: { type: String, enum: ['sm', 'md', 'lg'], default: 'md' },
    },
  },
  { timestamps: true }
);

userSchema.pre('save', async function preSave(next) {
  if (this.isModified('username') || !this.usernameLower) {
    this.usernameLower = this.username.toLowerCase();
  }
  if (!this.displayName) {
    this.displayName = this.username;
  }
  if (this.isModified('password')) {
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
  }
  next();
});

userSchema.methods.comparePassword = async function comparePassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

userSchema.methods.toPublicProfile = function toPublicProfile() {
  const showOnline = this.privacySettings?.showOnlineStatus !== false;
  const showLastSeen = this.privacySettings?.showLastSeen !== false;
  return {
    _id: this._id,
    username: this.username,
    displayName: this.displayName || this.username,
    avatar: this.avatar,
    bannerColor: this.bannerColor,
    bio: this.bio,
    status: showOnline ? this.status : 'offline',
    customStatus: this.customStatus,
    lastSeen: showLastSeen ? this.lastSeen : null,
    isEmailVerified: this.isEmailVerified,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
