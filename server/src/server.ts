import type { Server } from 'node:http';
import { createApp } from './app';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectDb, disconnectDb } from './db/connection';

async function main(): Promise<void> {
  await connectDb();
  logger.info('Connected to MongoDB');

  const server: Server = createApp().listen(env.PORT, () => {
    logger.info(`API listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  });

  // Stop taking new requests, let in-flight ones finish, then close the database.
  let closing = false;
  const shutdown = (signal: string) => {
    if (closing) {
      return;
    }
    closing = true;
    logger.info(`${signal} received, shutting down`);

    const force = setTimeout(() => {
      logger.error('Shutdown timed out, exiting');
      process.exit(1);
    }, 10_000);
    force.unref();

    server.close(() => {
      disconnectDb()
        .catch((error: unknown) => logger.error({ err: error }, 'Error closing MongoDB'))
        .finally(() => process.exit(0));
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

process.on('unhandledRejection', (reason) => {
  logger.fatal({ err: reason }, 'Unhandled promise rejection');
  process.exit(1);
});

main().catch((error: unknown) => {
  logger.fatal({ err: error }, 'Failed to start');
  process.exit(1);
});
