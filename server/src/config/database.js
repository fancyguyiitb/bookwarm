import mongoose from 'mongoose';
import { logger } from '../utils/logger.js';

const CONNECTION_OPTIONS = {
  // How long to look for a usable server, at startup and for each later operation.
  serverSelectionTimeoutMS: 10_000,
  maxPoolSize: 10,
  // Indexes are built explicitly at startup so that a failure stops the launch.
  autoIndex: false,
  autoCreate: false,
};

// Apply schema rules to updates as well as saves.
mongoose.set('runValidators', true);
// Without a connection, fail immediately instead of queueing operations.
mongoose.set('bufferCommands', false);

// True from a successful connection until a deliberate disconnect. Outside that
// period, a 'disconnected' event is not an outage.
let expectConnected = false;

mongoose.connection.on('connected', () => {
  logger.info({ database: mongoose.connection.name }, 'MongoDB connected');
});
mongoose.connection.on('disconnected', () => {
  if (expectConnected)
    logger.warn('MongoDB connection lost, the driver will keep trying to reconnect');
});
mongoose.connection.on('error', (err) => logger.error({ err }, 'MongoDB connection error'));

/** Resolves only once MongoDB has been reached and authenticated; rejects otherwise. */
export async function connectDatabase(uri, options = {}) {
  await mongoose.connect(uri, { ...CONNECTION_OPTIONS, ...options });
  expectConnected = true;
}

export async function disconnectDatabase() {
  expectConnected = false;
  await mongoose.disconnect();
}

/** Returns 'connected', 'disconnected', 'connecting' or 'disconnecting'. */
export function getDatabaseStatus() {
  return mongoose.STATES[mongoose.connection.readyState];
}

/**
 * Makes a round trip to MongoDB and rejects if it fails or takes too long. The
 * connection state alone can stay 'connected' for several seconds after an outage.
 */
export async function pingDatabase(timeoutMs = 2_000) {
  if (getDatabaseStatus() !== 'connected') throw new Error('MongoDB is not connected');

  let timer;
  const timeout = new Promise((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('MongoDB ping timed out')), timeoutMs);
  });
  try {
    await Promise.race([mongoose.connection.db.command({ ping: 1 }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
