import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { loadEnv } from './config/env.js';
import { ensureIndexes } from './models/index.js';
import { logger } from './utils/logger.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function registerShutdown(server) {
  let shuttingDown = false;

  async function shutdown(reason, exitCode) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ reason }, 'Shutting down');

    // Do not let a stuck request or socket block the exit forever.
    setTimeout(() => {
      logger.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    try {
      // Drain HTTP first so in-flight requests can still use the database.
      const closed = once(server, 'close');
      server.close();
      await closed;
      await disconnectDatabase();
      logger.info('Shutdown complete');
      process.exit(exitCode);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('SIGTERM', () => shutdown('SIGTERM', 0));

  // State is unknown after either of these, so exit and let the host restart the process.
  process.on('uncaughtException', (err) => {
    logger.fatal({ err }, 'Uncaught exception');
    shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (err) => {
    logger.fatal({ err }, 'Unhandled promise rejection');
    shutdown('unhandledRejection', 1);
  });
}

async function start() {
  const env = loadEnv();

  // Open the port only once the database is usable and its unique indexes exist.
  await connectDatabase(env.mongoUri);
  await ensureIndexes();

  const server = createApp(env).listen(env.port);
  // Rejects if the server emits 'error' first, for example when the port is in use.
  await once(server, 'listening');
  registerShutdown(server);
  logger.info({ port: env.port, environment: env.nodeEnv }, 'API listening');
}

try {
  await start();
} catch (err) {
  logger.fatal({ err }, 'Failed to start the API');
  process.exit(1);
}
