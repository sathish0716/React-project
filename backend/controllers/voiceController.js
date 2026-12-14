const crypto = require('crypto');
const VoiceSession = require('../models/VoiceSession');
const { asyncHandler } = require('../middleware/errorHandler');

function generateTemporaryTurnCredentials(secret, userId, ttlSeconds = 3600) {
  const unixExpiry = Math.floor(Date.now() / 1000) + ttlSeconds;
  const username = `${unixExpiry}:${userId}`;
  const credential = crypto
    .createHmac('sha1', secret)
    .update(username)
    .digest('base64');
  return { username, credential, ttlSeconds };
}

const getIceServers = asyncHandler(async (req, res) => {
  const stunRaw =
    process.env.STUN_URLS ||
    'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302';
  const iceServers = stunRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean)
    .map((urls) => ({ urls }));

  const turnUrlsRaw = process.env.TURN_URLS || process.env.TURN_URL || '';
  const turnUrls = turnUrlsRaw
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);

  let turnConfigured = false;
  let turnMode = 'none';
  let ttlSeconds = null;

  if (turnUrls.length > 0) {
    if (process.env.TURN_SECRET) {
      const ttl = Math.max(300, Number(process.env.TURN_TTL_SECONDS || 3600));
      const creds = generateTemporaryTurnCredentials(
        process.env.TURN_SECRET,
        req.user._id.toString(),
        ttl
      );
      iceServers.push({
        urls: turnUrls,
        username: creds.username,
        credential: creds.credential,
      });
      turnConfigured = true;
      turnMode = 'ephemeral_hmac';
      ttlSeconds = ttl;
    } else if (process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
      iceServers.push({
        urls: turnUrls,
        username: process.env.TURN_USERNAME,
        credential: process.env.TURN_CREDENTIAL,
      });
      turnConfigured = true;
      turnMode = 'static_credentials';
    }
  }

  res.json({
    success: true,
    iceServers,
    turnConfigured,
    turnMode,
    ttlSeconds,
    warning: turnConfigured
      ? null
      : 'TURN server is not configured. Calls use STUN only and may fail across strict NATs or mobile networks.',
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
  generateTemporaryTurnCredentials,
};
