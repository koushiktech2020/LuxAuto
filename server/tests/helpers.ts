import { randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, inject } from 'vitest';
import { createApp } from '../src/app';
import { MODELS } from '../src/db/register-models';
import { seedAccount } from '../src/seed/admin';
import { seedRoles, SUPER_ADMIN } from '../src/seed/roles';
import { DEMO_STAFF } from '../src/seed/sample-data';

export const PASSWORD = 'Passw0rd123';
export const ADMIN_EMAIL = 'admin@luxauto.example';

export const app = createApp();
export const api = () => request(app);

/** Gives the test file its own empty database on the shared mongod, and removes it afterwards. */
export function useDatabase(): void {
  beforeAll(async () => {
    await mongoose.connect(`${inject('mongoUri')}test_${randomUUID().replaceAll('-', '')}`);
    // Unique indexes only exist once built; do not let a test race them.
    await Promise.all(MODELS.map((model) => model.init()));
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
}

/** Roles, the admin account and one team member per role, all with the same known password. */
export async function seedTeam(): Promise<void> {
  const roles = await seedRoles();
  const superAdmin = roles.get(SUPER_ADMIN);
  if (!superAdmin) {
    throw new Error('Super Admin role missing');
  }
  await seedAccount(
    { fullName: 'Admin Panel', email: ADMIN_EMAIL, password: PASSWORD },
    superAdmin,
  );
  for (const member of DEMO_STAFF) {
    const role = roles.get(member.role);
    if (role) {
      await seedAccount({ ...member, password: PASSWORD }, role);
    }
  }
}

/** Signs in and returns the access token. */
export async function login(email: string, password = PASSWORD): Promise<string> {
  const response = await api().post('/api/v1/auth/login').send({ email, password }).expect(200);
  return response.body.data.accessToken as string;
}

export const as = (token: string) => ({ Authorization: `Bearer ${token}` });

export const ROLE_EMAILS = {
  admin: ADMIN_EMAIL,
  manager: 'manager@luxauto.example',
  sales: 'sales@luxauto.example',
  support: 'support@luxauto.example',
  editor: 'editor@luxauto.example',
} as const;

export const V1 = '/api/v1';
