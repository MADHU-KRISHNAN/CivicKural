const { MongoMemoryServer } = require('mongodb-memory-server');
const path = require('path');
const fs = require('fs');
const net = require('net');

const DEFAULT_PORT = 27017;
const DB_PATH = path.join(__dirname, '../data/db');

function checkPortInUse(port = DEFAULT_PORT) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    socket.setTimeout(1000);
    socket.once('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.once('timeout', () => {
      socket.destroy();
      resolve(false);
    });
    socket.once('error', () => {
      resolve(false);
    });
    socket.connect(port, '127.0.0.1');
  });
}

let mongodInstance = null;

async function startMongo() {
  if (!fs.existsSync(DB_PATH)) {
    fs.mkdirSync(DB_PATH, { recursive: true });
  }

  const portInUse = await checkPortInUse(DEFAULT_PORT);
  if (portInUse) {
    console.log(`MongoDB port ${DEFAULT_PORT} is already active.`);
    return null;
  }

  console.log('Starting local persistent MongoDB...');
  console.log(`Data directory: ${DB_PATH}`);

  mongodInstance = await MongoMemoryServer.create({
    instance: {
      port: DEFAULT_PORT,
      dbPath: DB_PATH,
      storageEngine: 'wiredTiger'
    }
  });

  console.log(`Local MongoDB is running successfully on port ${DEFAULT_PORT}!`);
  console.log(`Connection URI: mongodb://127.0.0.1:${DEFAULT_PORT}/samvad-civic-connect`);

  const shutdown = async () => {
    if (mongodInstance) {
      console.log('\nShutting down local MongoDB...');
      await mongodInstance.stop();
      mongodInstance = null;
      console.log('Local MongoDB stopped cleanly.');
    }
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return mongodInstance;
}

if (require.main === module) {
  startMongo().catch(err => {
    console.error('Failed to start local MongoDB:', err);
    process.exit(1);
  });
}

module.exports = { startMongo, checkPortInUse };
