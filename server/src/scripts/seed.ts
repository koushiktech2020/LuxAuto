/*
 * Seeds the database.
 *
 *   npm run seed:admin                 roles + the first admin account (safe for production)
 *   npm run seed:data                  sample cars, orders, users... plus demo team members
 *   npm run seed                       both
 *
 * Options:  --fresh        wipe the sample collections first (never touches admins or roles)
 *           --volume <n>   also generate n extra customers with orders and payments
 *           --force        allow seeding sample data when NODE_ENV=production
 */

import { parseArgs } from 'node:util';
import { env } from '../config/env';
import { connectDb, disconnectDb } from '../db/connection';
import '../db/register-models';
import { seedAccount, type SeedAccountResult } from '../seed/admin';
import { seedRoles, SUPER_ADMIN } from '../seed/roles';
import { DEMO_STAFF } from '../seed/sample-data';
import { seedSampleData } from '../seed/sample';

const TARGETS = ['admin', 'data', 'all'] as const;
type Target = (typeof TARGETS)[number];

function describe(result: SeedAccountResult): string {
  return result.created
    ? `  created  ${result.email}  password: ${result.password}`
    : `  exists   ${result.email}  (left unchanged)`;
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      fresh: { type: 'boolean', default: false },
      force: { type: 'boolean', default: false },
      volume: { type: 'string', default: '0' },
    },
  });

  const target = (positionals[0] ?? 'all') as Target;
  if (!TARGETS.includes(target)) {
    throw new Error(`Unknown target "${target}". Use one of: ${TARGETS.join(', ')}`);
  }
  const volume = Number(values.volume);
  if (!Number.isInteger(volume) || volume < 0 || volume > 100_000) {
    throw new Error('--volume must be a whole number between 0 and 100000');
  }

  const wantsData = target === 'data' || target === 'all';
  if (wantsData && env.isProduction && !values.force) {
    throw new Error(
      'Refusing to seed sample data in production. Use "seed:admin" for the first account, ' +
        'or pass --force if you really mean it.',
    );
  }

  await connectDb();

  try {
    const roles = await seedRoles();
    const superAdmin = roles.get(SUPER_ADMIN);
    if (!superAdmin) {
      throw new Error('Super Admin role could not be created');
    }
    console.log(`Roles ready: ${[...roles.keys()].join(', ')}`);

    if (target === 'admin' || target === 'all') {
      const admin = await seedAccount(
        {
          fullName: env.SEED_ADMIN_NAME,
          email: env.SEED_ADMIN_EMAIL,
          password: env.SEED_ADMIN_PASSWORD || undefined,
        },
        superAdmin,
      );
      console.log('Admin account:');
      console.log(describe(admin));
    }

    if (wantsData) {
      const report = await seedSampleData({ fresh: values.fresh, volume });
      console.log('Sample data:');
      for (const [name, count] of Object.entries(report)) {
        console.log(`  ${name.padEnd(16)} ${count}`);
      }

      console.log('Demo team members (one per role):');
      for (const member of DEMO_STAFF) {
        const role = roles.get(member.role);
        if (role) {
          console.log(describe(await seedAccount(member, role)));
        }
      }
    }
  } finally {
    await disconnectDb();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
