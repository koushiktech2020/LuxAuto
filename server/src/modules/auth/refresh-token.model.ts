import { Types, model } from 'mongoose';
import { createSchema } from '../../db/schema';

/**
 * One issued refresh token. Only a hash is stored, so a leaked database cannot be used to
 * sign in. Tokens rotate on every use and share a `family`: replaying an old one revokes the
 * whole family (see auth.service).
 */
export interface IRefreshToken {
  admin: Types.ObjectId;
  tokenHash: string;
  family: string;
  expiresAt: Date;
  revokedAt?: Date;
  userAgent?: string;
  ip?: string;
}

const refreshTokenSchema = createSchema<IRefreshToken>({
  admin: { type: Types.ObjectId, ref: 'Admin', required: true, index: true },
  tokenHash: { type: String, required: true },
  family: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true },
  revokedAt: Date,
  userAgent: { type: String, maxlength: 300 },
  ip: String,
});

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
// MongoDB removes expired tokens by itself.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = model<IRefreshToken>('RefreshToken', refreshTokenSchema);
