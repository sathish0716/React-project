const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema(
  {
    server: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Server',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 40,
    },
    color: {
      type: String,
      default: '#94A3B8',
    },
    position: {
      type: Number,
      default: 10,
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    permissions: {
      manageServer: { type: Boolean, default: false },
      manageChannels: { type: Boolean, default: false },
      manageRoles: { type: Boolean, default: false },
      kickMembers: { type: Boolean, default: false },
      banMembers: { type: Boolean, default: false },
      manageMessages: { type: Boolean, default: false },
      createInvites: { type: Boolean, default: true },
      sendMessages: { type: Boolean, default: true },
      connectVoice: { type: Boolean, default: true },
      streamVideo: { type: Boolean, default: true },
      viewAuditLog: { type: Boolean, default: false },
    },
  },
  { timestamps: true }
);

roleSchema.index({ server: 1, position: -1 });

module.exports = mongoose.model('Role', roleSchema);
