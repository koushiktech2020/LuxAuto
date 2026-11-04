import { join } from 'node:path';
import { z } from 'zod';
import { SERVER_ROOT } from './paths';

// Load `server/.env` when there is one; real environment variables always win over the file.
const envFile = join(SERVER_ROOT, '.env');
let envFileFound = true;
try {
  process.loadEnvFile(envFile);
} catch {
  // No .env file: rely on the process environment (containers, CI, hosting platforms).
  envFileFound = false;
}

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),

  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),

  CLIENT_ORIGINS: z
    .string()
    .default('http://localhost:4200')
    .transform((value) =>
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    ),

  JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
  ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),

  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),

  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),

  SEED_ADMIN_NAME: z.string().min(1).default('Admin Panel'),
  SEED_ADMIN_EMAIL: z.email().default('admin@luxauto.example'),
  SEED_ADMIN_PASSWORD: z.string().optional(),
});

const parsed = schema
  .refine(
    // The example file ships a placeholder; it must never reach a real deployment.
    (config) => config.NODE_ENV !== 'production' || !/change-?me/i.test(config.JWT_ACCESS_SECRET),
    {
      path: ['JWT_ACCESS_SECRET'],
      message: 'Replace the placeholder secret before running in production',
    },
  )
  .safeParse(process.env);

if (!parsed.success) {
  const problems = parsed.error.issues
    .map((issue) => `  - ${issue.path.join('.') || 'env'}: ${issue.message}`)
    .join('\n');
  // The logger needs this config, so a plain stderr write is the only option here.
  const hint = envFileFound
    ? ''
    : `\nNo .env file found at ${envFile}\nCreate it with:  cp server/.env.example server/.env  (then edit it)\n`;
  process.stderr.write(`Invalid environment configuration:\n${problems}\n${hint}`);
  process.exit(1);
}

export const env = {
  ...parsed.data,
  isProduction: parsed.data.NODE_ENV === 'production',
  isTest: parsed.data.NODE_ENV === 'test',
};

export type Env = typeof env;
