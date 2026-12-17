import mongoose from 'mongoose';

const SERVER_SELECTION_TIMEOUT_MS = 10_000;

/** Resolves only once MongoDB has been reached and authenticated; rejects otherwise. */
export async function connectDatabase(uri) {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: SERVER_SELECTION_TIMEOUT_MS });

  // The driver reconnects by itself after the first connection; these make outages visible.
  mongoose.connection.on('error', (error) => console.error('MongoDB error:', error.message));
  mongoose.connection.on('disconnected', () => console.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => console.info('MongoDB reconnected'));
}

export async function disconnectDatabase() {
  await mongoose.disconnect();
}

/** Returns 'connected', 'disconnected', 'connecting' or 'disconnecting'. */
export function getDatabaseStatus() {
  return mongoose.STATES[mongoose.connection.readyState];
}
