const mongoose = require('mongoose');

const channelSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Channel name is required'],
      trim: true,
      lowercase: true,
      minlength: [1, 'Channel name is required'],
      maxlength: [60, 'Channel name cannot exceed 60 characters'],
    },
    topic: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    type: {
      type: String,
      enum: ['text', 'voice', 'video'],
      default: 'text',
    },
    server: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Server',
      required: true,
      index: true,
    },
    position: {
      type: Number,
      default: 0,
    },
    isPrivate: {
      type: Boolean,
      default: false,
    },
    allowedRoles: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Role',
      },
    ],
    pinnedMessages: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Message',
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

channelSchema.index({ server: 1, position: 1 });
channelSchema.index({ name: 'text', topic: 'text' });

module.exports = mongoose.model('Channel', channelSchema);
