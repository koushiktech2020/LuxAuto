/*
 * Creates and updates every index the models declare.
 *
 *   npm run db:indexes
 *
 * The API builds indexes by itself outside production (autoIndex); in production that is
 * switched off so a deploy cannot trigger a heavy index build, and this script is run
 * deliberately instead.
 */

import { connectDb, disconnectDb } from '../db/connection';
import { MODELS } from '../db/register-models';

async function main(): Promise<void> {
  await connectDb();
  try {
    for (const model of MODELS) {
      const dropped = await model.syncIndexes();
      console.log(
        `  ${model.modelName.padEnd(16)} indexes in sync${dropped.length > 0 ? ` (dropped: ${dropped.join(', ')})` : ''}`,
      );
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
