const crypto = require('crypto');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { asyncHandler } = require('../middleware/errorHandler');
const { signToken, setAuthCookie, clearAuthCookie } = require('../middleware/auth');
const { sendMail, isSmtpConfigured } = require('../config/mailer');
const { sanitizeText } = require('../utils/sanitize');

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function formatSelfUser(user) {
  return {
    _id: user._id,
    username: user.username,
    displayName: user.displayName || user.username,
    email: user.email,
    avatar: user.avatar,
    bannerColor: user.bannerColor,
    bio: user.bio,
    status: user.status,
    customStatus: user.customStatus,
    lastSeen: user.lastSeen,
    isEmailVerified: user.isEmailVerified,
    privacySettings: user.privacySettings,
    notificationSettings: user.notificationSettings,
    appearanceSettings: user.appearanceSettings,
    servers: user.servers,
    createdAt: user.createdAt,
  };
}

async function issueVerificationEmail(user) {
  const rawToken = crypto.randomBytes(32).toString('hex');
  user.emailVerificationToken = hashToken(rawToken);
  user.emailVerificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const verifyUrl = `${clientUrl}/verify-email?token=${rawToken}`;

  await sendMail({
    to: user.email,
    subject: 'Verify your ConnectX email address',
    text: `Welcome to ConnectX, ${user.username}! Verify your email by opening: ${verifyUrl}`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;padding:24px;background:#0f172a;color:#f8fafc;border-radius:12px;">
        <h2 style="margin-top:0;color:#818cf8;">Welcome to ConnectX</h2>
        <p>Hi <strong>${sanitizeText(user.username)}</strong>,</p>
        <p>Please verify your email address to unlock all ConnectX features.</p>
        <a href="${verifyUrl}" style="display:inline-block;padding:12px 20px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Verify Email</a>
        <p style="margin-top:16px;font-size:12px;color:#94a3b8;">If the button does not work, copy this link: ${verifyUrl}</p>
      </div>
    `,
  });

  return rawToken;
}

const register = asyncHandler(async (req, res) => {
  const username = sanitizeText(req.body.username);
  const displayName = sanitizeText(req.body.displayName || username);
  const email = (req.body.email || '').trim().toLowerCase();
  const password = req.body.password;

  const existingEmail = await User.findOne({ email });
  if (existingEmail) {
    throw new AppError('An account with this email already exists', 409);
  }

  const existingUsername = await User.findOne({ usernameLower: username.toLowerCase() });
  if (existingUsername) {
    throw new AppError('This username is already taken', 409);
  }

  const user = await User.create({
    username,
    displayName,
    email,
    password,
    status: 'online',
    lastSeen: new Date(),
  });

  const rawVerificationToken = await issueVerificationEmail(user);
  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.status(201).json({
    success: true,
    message: 'Account created! Please check your email to verify your address.',
    token,
    user: formatSelfUser(user),
    ...(!isSmtpConfigured() && process.env.NODE_ENV !== 'production'
      ? { devVerificationToken: rawVerificationToken }
      : {}),
  });
});

const login = asyncHandler(async (req, res) => {
  const identifier = (req.body.emailOrUsername || req.body.email || '').trim().toLowerCase();
  const password = req.body.password;

  if (!identifier || !password) {
    throw new AppError('Email/username and password are required', 400);
  }

  const user = await User.findOne({
    $or: [{ email: identifier }, { usernameLower: identifier }],
  }).select('+password');

  if (!user || !(await user.comparePassword(password))) {
    throw new AppError('Invalid credentials', 401);
  }

  user.status = user.status === 'offline' ? 'online' : user.status;
  user.lastSeen = new Date();
  await user.save({ validateBeforeSave: false });

  const token = signToken(user._id);
  setAuthCookie(res, token);

  res.json({
    success: true,
    token,
    user: formatSelfUser(user),
  });
});

const logout = asyncHandler(async (req, res) => {
  req.user.status = 'offline';
  req.user.lastSeen = new Date();
  await req.user.save({ validateBeforeSave: false });
  clearAuthCookie(res);

  res.json({
    success: true,
    message: 'Logged out successfully',
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    user: formatSelfUser(req.user),
  });
});

const verifyEmail = asyncHandler(async (req, res) => {
  const rawToken = req.body.token || req.params.token || req.query.token;
  if (!rawToken) {
    throw new AppError('Verification token is required', 400);
  }

  const hashed = hashToken(rawToken);
  const user = await User.findOne({
    emailVerificationToken: hashed,
    emailVerificationExpires: { $gt: new Date() },
  }).select('+emailVerificationToken +emailVerificationExpires');

  if (!user) {
    throw new AppError('Verification link is invalid or has expired', 400);
  }

  user.isEmailVerified = true;
  user.emailVerificationToken = undefined;
  user.emailVerificationExpires = undefined;
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Email verified successfully',
    user: formatSelfUser(user),
  });
});

const resendVerification = asyncHandler(async (req, res) => {
  if (req.user.isEmailVerified) {
    return res.json({ success: true, message: 'Email is already verified' });
  }
  const rawToken = await issueVerificationEmail(req.user);
  res.json({
    success: true,
    message: 'Verification email sent',
    ...(!isSmtpConfigured() && process.env.NODE_ENV !== 'production'
      ? { devVerificationToken: rawToken }
      : {}),
  });
});

const forgotPassword = asyncHandler(async (req, res) => {
  const email = (req.body.email || '').trim().toLowerCase();
  const user = await User.findOne({ email });

  if (!user) {
    return res.json({
      success: true,
      message: 'If an account with that email exists, a reset link has been sent.',
    });
  }

  const rawResetToken = crypto.randomBytes(32).toString('hex');
  user.passwordResetToken = hashToken(rawResetToken);
  user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
  await user.save({ validateBeforeSave: false });

  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';
  const resetUrl = `${clientUrl}/reset-password?token=${rawResetToken}`;

  await sendMail({
    to: user.email,
    subject: 'Reset your ConnectX password',
    text: `Reset your ConnectX password using this link (valid for 1 hour): ${resetUrl}`,
    html: `
      <div style="font-family:Inter,Arial,sans-serif;padding:24px;background:#0f172a;color:#f8fafc;border-radius:12px;">
        <h2 style="margin-top:0;color:#818cf8;">ConnectX Password Reset</h2>
        <p>Click the button below to choose a new password. This link expires in 1 hour.</p>
        <a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#6366f1;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a>
      </div>
    `,
  });

  res.json({
    success: true,
    message: 'If an account with that email exists, a reset link has been sent.',
    ...(!isSmtpConfigured() && process.env.NODE_ENV !== 'production'
      ? { devResetToken: rawResetToken }
      : {}),
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.body;
  if (!token || !password) {
    throw new AppError('Reset token and new password are required', 400);
  }

  const hashed = hashToken(token);
  const user = await User.findOne({
    passwordResetToken: hashed,
    passwordResetExpires: { $gt: new Date() },
  }).select('+passwordResetToken +passwordResetExpires');

  if (!user) {
    throw new AppError('Password reset token is invalid or has expired', 400);
  }

  user.password = password;
  user.passwordResetToken = undefined;
  user.passwordResetExpires = undefined;
  await user.save();

  const authToken = signToken(user._id);
  setAuthCookie(res, authToken);

  res.json({
    success: true,
    message: 'Password has been reset successfully',
    token: authToken,
    user: formatSelfUser(user),
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');

  if (!user || !(await user.comparePassword(currentPassword))) {
    throw new AppError('Current password is incorrect', 401);
  }

  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Password updated successfully',
  });
});

module.exports = {
  register,
  login,
  logout,
  getMe,
  verifyEmail,
  resendVerification,
  forgotPassword,
  resetPassword,
  changePassword,
  formatSelfUser,
};
