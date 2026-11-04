import bcrypt from 'bcrypt';
import { env } from '../../config/env';

export const hashPassword = (plain: string): Promise<string> =>
  bcrypt.hash(plain, env.BCRYPT_ROUNDS);

export const verifyPassword = (plain: string, hash: string): Promise<boolean> =>
  bcrypt.compare(plain, hash);

let decoy: Promise<string> | undefined;

/**
 * Burns the same time as a real check. Used when the email is unknown so response timing
 * does not reveal which addresses have accounts.
 */
export async function spendPasswordCheck(plain: string): Promise<void> {
  decoy ??= hashPassword('not-a-real-password');
  await bcrypt.compare(plain, await decoy);
}
