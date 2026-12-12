require('dotenv').config();
const express = require('express'); // Kept for Vercel Node backend entrypoint detection
const http = require('http');
const { Server: SocketIOServer } = require('socket.io');
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { initSockets } = require('./sockets/socketHandler');
const logger = require('./utils/logger');

const PORT = Number(process.env.PORT || 5000);

const server = http.createServer(app);
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

const io = new SocketIOServer(server, {
  cors: {
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin) || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(new Error('Not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

initSockets(io);

// Start standalone HTTP server when not running inside Vercel serverless runtime
if (!process.env.VERCEL && require.main === module) {
  connectDB()
    .then(() => {
      server.listen(PORT, () => {
        logger.info(`ConnectX backend running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      logger.error('Failed to start server:', err);
      process.exit(1);
    });

  const shutdown = async () => {
    logger.info('Shutting down ConnectX backend...');
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

// Keep reference to express for static analysis
void express;

module.exports = server;
