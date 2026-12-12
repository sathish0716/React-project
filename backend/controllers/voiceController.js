const VoiceSession = require('../models/VoiceSession');
const { asyncHandler } = require('../middleware/errorHandler');

const getIceServers = asyncHandler(async (req, res) => {
  const stunRaw = process.env.STUN_URLS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302';
  const iceServers = stunRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }));

  if (process.env.TURN_URL) {
    iceServers.push({
      urls: process.env.TURN_URL,
      ...(process.env.TURN_USERNAME ? { username: process.env.TURN_USERNAME } : {}),
      ...(process.env.TURN_CREDENTIAL ? { credential: process.env.TURN_CREDENTIAL } : {}),
    });
  }

  res.json({
    success: true,
    iceServers,
  });
});

const getServerVoiceSessions = asyncHandler(async (req, res) => {
  const sessions = await VoiceSession.find({
    server: req.server._id,
    status: 'active',
  }).populate('participants.user', 'username displayName avatar status');

  res.json({
    success: true,
    sessions,
  });
});

module.exports = {
  getIceServers,
  getServerVoiceSessions,
};
