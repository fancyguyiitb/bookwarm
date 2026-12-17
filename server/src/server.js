import { once } from 'node:events';
import { createApp } from './app.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { loadEnv } from './config/env.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;

function registerShutdown(server) {
  let shuttingDown = false;

  async function shutdown(reason, exitCode) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.info(`${reason} received, shutting down`);

    // Do not let a stuck request or socket block the exit forever.
    setTimeout(() => {
      console.error('Shutdown timed out, forcing exit');
      process.exit(1);
    }, SHUTDOWN_TIMEOUT_MS).unref();

    try {
      // Drain HTTP first so in-flight requests can still use the database.
      const closed = once(server, 'close');
      server.close();
      await closed;
      await disconnectDatabase();
      console.info('Shutdown complete');
      process.exit(exitCode);
    } catch (error) {
      console.error('Error during shutdown:', error);
      process.exit(1);
    }
  }

  process.on('SIGINT', () => shutdown('SIGINT', 0));
  process.on('SIGTERM', () => shutdown('SIGTERM', 0));

  // State is unknown after either of these, so exit and let the host restart the process.
  process.on('uncaughtException', (error) => {
    console.error(error);
    shutdown('uncaughtException', 1);
  });
  process.on('unhandledRejection', (reason) => {
    console.error(reason);
    shutdown('unhandledRejection', 1);
  });
}

async function start() {
  const env = loadEnv();

  if (env.mongoUri) {
    await connectDatabase(env.mongoUri);
    console.info('MongoDB connected');
  } else {
    console.warn('MONGODB_URI is not set: starting WITHOUT a database connection');
  }

  const server = createApp(env).listen(env.port);
  // Rejects if the server emits 'error' first, for example when the port is in use.
  await once(server, 'listening');
  registerShutdown(server);
  console.info(`API listening on http://localhost:${env.port} (${env.nodeEnv})`);
}

try {
  await start();
} catch (error) {
  console.error('Failed to start the API:', error.message);
  process.exit(1);
}
