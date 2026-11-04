import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { unauthorized } from '../../common/errors';

const ISSUER = 'luxauto-api';
const AUDIENCE = 'luxauto-admin';

/** Short-lived JWT carrying only the admin id; roles are looked up fresh on every request. */
export function signAccessToken(adminId: string): string {
  return jwt.sign({}, env.JWT_ACCESS_SECRET, {
    algorithm: 'HS256',
    subject: adminId,
    // Unique per token, so two tokens issued in the same second are still different.
    jwtid: randomUUID(),
    issuer: ISSUER,
    audience: AUDIENCE,
    expiresIn: env.ACCESS_TOKEN_TTL_SECONDS,
  });
}

/** Returns the admin id inside a valid access token; anything else is a 401. */
export function verifyAccessToken(token: string): string {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    if (typeof payload === 'object' && typeof payload.sub === 'string') {
      return payload.sub;
    }
  } catch {
    // fall through to the single error below: callers never learn why a token was rejected
  }
  throw unauthorized('Invalid or expired access token', 'INVALID_TOKEN');
}

/** Opaque random token; the client keeps this, the database keeps only its hash. */
export const generateRefreshToken = (): string => randomBytes(48).toString('base64url');

export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
