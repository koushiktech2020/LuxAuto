/*
 * Starts a real MongoDB on this machine, for development without installing MongoDB.
 *
 *   npm run db:local
 *
 * Data is kept in server/.data/mongo between runs. The first run downloads the MongoDB
 * binary (a few hundred MB, cached afterwards). Point MONGODB_URI at the printed address.
 * This is a development convenience: production should use a managed MongoDB or your own.
 */

import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { SERVER_ROOT } from '../config/paths';

const PORT = Number(process.env['LOCAL_DB_PORT'] ?? 27017);
const dbPath = resolve(SERVER_ROOT, '.data', 'mongo');

async function main(): Promise<void> {
  await mkdir(dbPath, { recursive: true });

  const server = await MongoMemoryServer.create({
    instance: { port: PORT, dbPath, storageEngine: 'wiredTiger' },
  });
  console.log(`MongoDB is running at ${server.getUri()}`);
  console.log(`Use MONGODB_URI=${server.getUri()}luxauto   (Ctrl+C to stop)`);

  const stop = async () => {
    await server.stop({ doCleanup: false }); // keep the data files
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
