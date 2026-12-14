require('dotenv').config();
const express = require('express'); // Kept for Vercel Node backend entrypoint detection
const http = require('http');
const net = require('net');
const { Server: SocketIOServer } = require('socket.io');
const app = require('./app');
const { connectDB, disconnectDB } = require('./config/db');
const { initSockets } = require('./sockets/socketHandler');
const logger = require('./utils/logger');

const PORT = Number(process.env.PORT || 5000);

function ensurePortAvailable(port) {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', (err) => reject(err));
    tester.once('listening', () => tester.close(() => resolve()));
    tester.listen(port);
  });
}

const server = http.createServer(app);
const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim());

const io = new SocketIOServer(server, {
  pingInterval: 25000,
  pingTimeout: 20000,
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
  ensurePortAvailable(PORT)
    .then(() => connectDB())
    .then(() => {
      server.listen(PORT, () => {
        logger.info(`ConnectX backend running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      if (err.code === 'EADDRINUSE') {
        logger.error(
          `Port ${PORT} is already in use. Stop the existing backend process before starting another.`
        );
      } else {
        logger.error('Failed to start server:', err);
      }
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
