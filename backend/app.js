const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const { connectDB } = require('./config/db');
const { apiLimiter } = require('./middleware/rateLimiter');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { UPLOADS_DIR } = require('./services/storageService');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const serverRoutes = require('./routes/serverRoutes');
const channelRoutes = require('./routes/channelRoutes');
const messageRoutes = require('./routes/messageRoutes');
const friendRoutes = require('./routes/friendRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const voiceRoutes = require('./routes/voiceRoutes');

const app = express();

// Trust reverse proxy headers (Render, Railway, Vercel) for rate limiting & secure cookies
app.set('trust proxy', 1);

// Security headers
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self)');
  next();
});

// CORS
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  })
);

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Static local uploads fallback
app.use('/uploads', express.static(UPLOADS_DIR));

// Rate limiting on API
app.use('/api', apiLimiter);

// Health check
app.get('/api/health', async (req, res) => {
  let dbState = mongoose.connection.readyState;
  if (dbState !== 1 && (process.env.MONGO_URI || process.env.MONGODB_URI)) {
    try {
      await connectDB();
      dbState = mongoose.connection.readyState;
    } catch {
      // report disconnected state
    }
  }
  res.json({
    success: true,
    service: 'ConnectX API',
    dbConnected: dbState === 1,
    timestamp: new Date().toISOString(),
  });
});

// Ensure MongoDB connection before API routes (supports serverless cold starts)
app.use('/api', async (req, res, next) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB();
    }
    next();
  } catch (err) {
    next(err);
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/servers', serverRoutes);
app.use('/api/channels', channelRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/friends', friendRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/voice', voiceRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
