const mongoose = require('mongoose');
const path = require('path');
const logger = require('./logger');

let localMongoServer = null;

const connectDB = async () => {
  try {
    if (!process.env.MONGODB_URI) {
      logger.warn('No MONGODB_URI provided in environment variables');
      logger.info('Running in demo mode - some features may not work without a database');
      return;
    }

    const uri = process.env.MONGODB_URI;

    // If configured to use local MongoDB (127.0.0.1 or localhost), ensure local instance is running
    if (uri.includes('127.0.0.1') || uri.includes('localhost')) {
      try {
        const { checkPortInUse, startMongo } = require(path.join(__dirname, '../../scripts/start-local-mongo'));
        const portInUse = await checkPortInUse(27017);
        if (!portInUse) {
          logger.info('Local MongoDB not detected on port 27017. Starting persistent local MongoDB...');
          localMongoServer = await startMongo();
        }
      } catch (localErr) {
        logger.warn(`Could not auto-start local MongoDB runner: ${localErr.message}`);
      }
    }

    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000, // Timeout after 5s instead of 30s
      socketTimeoutMS: 45000, // Close sockets after 45s of inactivity
    });
    
    logger.info(`MongoDB Connected: ${conn.connection.host}`);
    
    // Graceful shutdown
    const cleanup = async () => {
      try {
        await mongoose.connection.close();
        if (localMongoServer) {
          await localMongoServer.stop();
          localMongoServer = null;
        }
        logger.info('MongoDB connection closed.');
      } catch (err) {
        logger.error(`Error during MongoDB shutdown: ${err.message}`);
      }
      process.exit(0);
    };

    process.on('SIGINT', cleanup);
    process.on('SIGTERM', cleanup);
    
  } catch (error) {
    logger.error(`Error connecting to MongoDB: ${error.message}`);
    logger.warn('Failed to connect to MongoDB. Server will continue without database.');
    logger.info('To fix this:');
    logger.info('1. Install MongoDB locally, or');
    logger.info('2. Use MongoDB Atlas (cloud), or');
    logger.info('3. Update MONGODB_URI in your .env file');
  }
};

// Connection event listeners
mongoose.connection.on('error', (err) => {
  logger.error(`MongoDB connection error: ${err}`);
});

mongoose.connection.on('disconnected', () => {
  logger.warn('MongoDB disconnected');
});

mongoose.connection.on('reconnected', () => {
  logger.info('MongoDB reconnected');
});

module.exports = connectDB;
