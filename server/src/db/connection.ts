import mongoose from 'mongoose';
import { env } from '../config/env';
import { logger } from '../config/logger';

mongoose.set('strictQuery', true);

export async function connectDb(uri: string = env.MONGODB_URI): Promise<void> {
  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));

  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10_000,
    // Index builds on boot are handy in development; in production run `npm run db:indexes`.
    autoIndex: !env.isProduction,
  });
}

export async function disconnectDb(): Promise<void> {
  // Closing on purpose is not worth a warning.
  mongoose.connection.removeAllListeners('disconnected');
  await mongoose.disconnect();
}

/** True once the driver has an open connection; used by the readiness probe. */
export function isDbReady(): boolean {
  return mongoose.connection.readyState === 1;
}
