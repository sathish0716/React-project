const mongoose = require('mongoose');

const serverMemberSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    roles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Role',
      },
    ],
    nickname: {
      type: String,
      trim: true,
      maxlength: 32,
      default: '',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const serverBanSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    bannedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      maxlength: 300,
      default: '',
    },
    bannedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const serverSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Server name is required'],
      trim: true,
      minlength: [2, 'Server name must be at least 2 characters'],
      maxlength: [80, 'Server name cannot exceed 80 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    icon: {
      type: String,
      default: '',
    },
    iconPublicId: {
      type: String,
      default: '',
    },
    bannerColor: {
      type: String,
      default: '#6366F1',
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    isPublic: {
      type: Boolean,
      default: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['General', 'Gaming', 'Technology', 'Education', 'Creative', 'Music', 'Community'],
      default: 'General',
      index: true,
    },
    tags: [
      {
        type: String,
        trim: true,
        maxlength: 24,
      },
    ],
    members: [serverMemberSchema],
    bans: [serverBanSchema],
    channels: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Channel',
      },
    ],
    defaultRole: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
    },
  },
  { timestamps: true }
);

serverSchema.index({ name: 'text', description: 'text', tags: 'text' });
serverSchema.index({ 'members.user': 1 });

module.exports = mongoose.model('Server', serverSchema);
