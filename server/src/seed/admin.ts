import { randomBytes } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import { Admin } from '../modules/admins/admin.model';
import { passwordSchema } from '../modules/auth/auth.schema';
import { hashPassword } from '../modules/auth/password.service';
import type { IRole } from '../modules/roles/role.model';

/** A random password that passes the password policy; shown once and never stored in clear. */
export function generatePassword(): string {
  for (;;) {
    const candidate = randomBytes(18).toString('base64url').slice(0, 16);
    if (passwordSchema.safeParse(candidate).success) {
      return candidate;
    }
  }
}

export interface SeedAccount {
  fullName: string;
  email: string;
  /** Left out, a random password is generated and returned. */
  password?: string;
}

export interface SeedAccountResult {
  email: string;
  created: boolean;
  /** Only set for accounts created by this call. */
  password?: string;
}

/** Creates the account when it does not exist yet; an existing account is left untouched. */
export async function seedAccount(
  account: SeedAccount,
  role: HydratedDocument<IRole>,
): Promise<SeedAccountResult> {
  const email = account.email.trim().toLowerCase();
  if (await Admin.exists({ email })) {
    return { email, created: false };
  }

  const password = account.password ?? generatePassword();
  const checked = passwordSchema.safeParse(password);
  if (!checked.success) {
    throw new Error(`Password for ${email} is too weak: ${checked.error.issues[0]?.message}`);
  }

  await Admin.create({
    fullName: account.fullName,
    email,
    role: role._id,
    passwordHash: await hashPassword(password),
  });
  return { email, created: true, password };
}
