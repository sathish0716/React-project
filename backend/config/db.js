const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const logger = require('../utils/logger');

let memoryServer = null;
let connectPromise = null;

async function connectDB() {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectPromise) {
    return connectPromise;
  }

  const mongoUri =
    process.env.MONGO_URI ||
    process.env.MONGODB_URI ||
    'mongodb://127.0.0.1:27017/connectx';
  const allowLocalEmbeddedFallback =
    !process.env.VERCEL && process.env.ENABLE_IN_MEMORY_DB === 'true';

  mongoose.set('strictQuery', true);

  connectPromise = (async () => {
    try {
      await mongoose.connect(mongoUri, {
        serverSelectionTimeoutMS: 5000,
      });
      logger.info(`MongoDB connected: ${mongoose.connection.host} (${mongoose.connection.name})`);
      return mongoose.connection;
    } catch (err) {
      connectPromise = null;
      if (!allowLocalEmbeddedFallback) {
        logger.error('MongoDB connection error:', err.message);
        throw err;
      }

      const dbPath = path.join(__dirname, '..', 'data', 'db');
      fs.mkdirSync(dbPath, { recursive: true });

      logger.warn(
        `External MongoDB unavailable (${err.message}). Starting persistent embedded MongoDB at ${dbPath}.`
      );
      const { MongoMemoryServer } = require('mongodb-memory-server');
      memoryServer = await MongoMemoryServer.create({
        instance: {
          dbName: 'connectx',
          dbPath,
          storageEngine: 'wiredTiger',
        },
      });
      const embeddedUri = memoryServer.getUri('connectx');
      await mongoose.connect(embeddedUri);
      logger.info(`Persistent embedded MongoDB connected (${dbPath})`);
      return mongoose.connection;
    }
  })();

  return connectPromise;
}

async function disconnectDB() {
  connectPromise = null;
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

module.exports = { connectDB, disconnectDB };
