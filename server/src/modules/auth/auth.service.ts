import { randomUUID } from 'node:crypto';
import type { HydratedDocument } from 'mongoose';
import { env } from '../../config/env';
import { AppError, forbidden, unauthorized } from '../../common/errors';
import { Admin, type IAdmin } from '../admins/admin.model';
import type { IRole } from '../roles/role.model';
import { MODULE_KEYS, type AccessMap } from '../roles/permissions';
import type { AdminProfile } from './auth.types';
import { RefreshToken } from './refresh-token.model';
import { hashPassword, spendPasswordCheck, verifyPassword } from './password.service';
import { generateRefreshToken, hashToken, signAccessToken } from './token.service';

export interface SessionMeta {
  userAgent?: string;
  ip?: string;
}

export interface Session {
  accessToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
  refreshToken: string;
  refreshExpiresAt: Date;
  admin: AdminProfile;
}

type AdminWithRole = Omit<HydratedDocument<IAdmin>, 'role'> & { role: HydratedDocument<IRole> };

const INVALID_CREDENTIALS = 'Incorrect email or password';

/** The role's access as a plain map covering every module (missing ones count as none). */
export function accessOf(role: HydratedDocument<IRole>): AccessMap {
  return Object.fromEntries(
    MODULE_KEYS.map((key) => [key, role.access?.[key] ?? 'none']),
  ) as AccessMap;
}

export function toProfile(admin: AdminWithRole): AdminProfile {
  return {
    id: admin.id,
    fullName: admin.fullName,
    email: admin.email,
    phone: admin.phone,
    status: admin.status,
    role: { id: admin.role.id, name: admin.role.name },
    access: accessOf(admin.role),
    lastLoginAt: admin.lastLoginAt,
  };
}

async function issueSession(
  admin: AdminWithRole,
  family: string,
  meta: SessionMeta,
): Promise<Session> {
  const refreshToken = generateRefreshToken();
  const refreshExpiresAt = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);

  await RefreshToken.create({
    admin: admin._id,
    tokenHash: hashToken(refreshToken),
    family,
    expiresAt: refreshExpiresAt,
    userAgent: meta.userAgent,
    ip: meta.ip,
  });

  return {
    accessToken: signAccessToken(admin.id),
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
    refreshToken,
    refreshExpiresAt,
    admin: toProfile(admin),
  };
}

async function loadAdmin(id: unknown): Promise<AdminWithRole | null> {
  const admin = await Admin.findById(id).populate('role');
  return admin?.role ? (admin as unknown as AdminWithRole) : null;
}

export async function login(email: string, password: string, meta: SessionMeta): Promise<Session> {
  const found = await Admin.findOne({ email }).select('+passwordHash').populate('role');

  if (!found?.role) {
    await spendPasswordCheck(password);
    throw unauthorized(INVALID_CREDENTIALS, 'INVALID_CREDENTIALS');
  }
  if (!(await verifyPassword(password, found.passwordHash))) {
    throw unauthorized(INVALID_CREDENTIALS, 'INVALID_CREDENTIALS');
  }
  if (found.status !== 'active') {
    throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been disabled');
  }

  found.lastLoginAt = new Date();
  await found.save();
  return issueSession(found as unknown as AdminWithRole, randomUUID(), meta);
}

const revokeFamily = (family: string) =>
  RefreshToken.updateMany(
    { family, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );

/**
 * Swaps a refresh token for a fresh pair. Every token works once: presenting one that was
 * already used means it leaked (or a client raced itself), so the whole chain is revoked
 * and the user has to sign in again.
 */
export async function refresh(rawToken: string, meta: SessionMeta): Promise<Session> {
  const stored = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) });
  if (!stored || stored.expiresAt.getTime() <= Date.now()) {
    throw unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }

  // Claim the token atomically so two simultaneous requests cannot both succeed.
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } },
  );
  if (!claimed) {
    await revokeFamily(stored.family);
    throw unauthorized('Refresh token was already used', 'REFRESH_TOKEN_REUSED');
  }

  const admin = await loadAdmin(stored.admin);
  if (!admin || admin.status !== 'active') {
    await revokeFamily(stored.family);
    throw unauthorized('Invalid refresh token', 'INVALID_REFRESH_TOKEN');
  }
  return issueSession(admin, stored.family, meta);
}

/** Ends the session the token belongs to. Unknown tokens are ignored: logout never fails. */
export async function logout(rawToken: string | undefined): Promise<void> {
  if (!rawToken) {
    return;
  }
  const stored = await RefreshToken.findOne({ tokenHash: hashToken(rawToken) });
  if (stored) {
    await revokeFamily(stored.family);
  }
}

export async function getProfile(adminId: string): Promise<AdminProfile> {
  const admin = await loadAdmin(adminId);
  if (!admin) {
    throw unauthorized();
  }
  return toProfile(admin);
}

/**
 * Changes the password, ends every other session and starts a new one for this device, so
 * anyone who had the old password is signed out.
 */
export async function changePassword(
  adminId: string,
  currentPassword: string,
  newPassword: string,
  meta: SessionMeta,
): Promise<Session> {
  const admin = await Admin.findById(adminId).select('+passwordHash').populate('role');
  if (!admin?.role) {
    throw unauthorized();
  }
  if (!(await verifyPassword(currentPassword, admin.passwordHash))) {
    throw forbidden('The current password is incorrect');
  }

  admin.passwordHash = await hashPassword(newPassword);
  await admin.save();
  await RefreshToken.deleteMany({ admin: admin._id });
  return issueSession(admin as unknown as AdminWithRole, randomUUID(), meta);
}
