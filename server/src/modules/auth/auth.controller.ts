import type { CookieOptions, Request, Response } from 'express';
import { env } from '../../config/env';
import { unauthorized } from '../../common/errors';
import { bodyOf } from '../../common/http';
import { done, ok } from '../../common/response';
import { authOf } from './auth.middleware';
import type { ChangePasswordBody, LoginBody } from './auth.schema';
import * as authService from './auth.service';

const REFRESH_COOKIE = 'luxauto_rt';

/** Only the auth routes ever need the refresh cookie, so it is not sent anywhere else. */
const COOKIE_PATH = '/api/v1/auth';

const cookieBase = (): CookieOptions => ({
  httpOnly: true,
  secure: env.isProduction || env.COOKIE_SAMESITE === 'none',
  sameSite: env.COOKIE_SAMESITE,
  path: COOKIE_PATH,
});

const metaOf = (req: Request): authService.SessionMeta => ({
  userAgent: req.get('user-agent'),
  ip: req.ip,
});

/** Sets the refresh cookie and sends the access token plus the signed-in admin. */
function sendSession(res: Response, session: authService.Session, message: string): void {
  res.cookie(REFRESH_COOKIE, session.refreshToken, {
    ...cookieBase(),
    expires: session.refreshExpiresAt,
  });
  ok(
    res,
    {
      accessToken: session.accessToken,
      expiresIn: session.expiresIn,
      admin: session.admin,
    },
    message,
  );
}

export async function login(req: Request, res: Response) {
  const { email, password } = bodyOf<LoginBody>(req);
  sendSession(res, await authService.login(email, password, metaOf(req)), 'Signed in successfully');
}

export async function refresh(req: Request, res: Response) {
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  if (typeof token !== 'string' || token.length === 0) {
    throw unauthorized('Missing refresh token', 'INVALID_REFRESH_TOKEN');
  }
  sendSession(res, await authService.refresh(token, metaOf(req)), 'Session refreshed');
}

export async function logout(req: Request, res: Response) {
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  await authService.logout(typeof token === 'string' ? token : undefined);
  res.clearCookie(REFRESH_COOKIE, cookieBase());
  done(res, 'Signed out successfully');
}

export async function me(req: Request, res: Response) {
  ok(res, await authService.getProfile(authOf(req).adminId), 'Profile fetched successfully');
}

export async function changePassword(req: Request, res: Response) {
  const { currentPassword, newPassword } = bodyOf<ChangePasswordBody>(req);
  const session = await authService.changePassword(
    authOf(req).adminId,
    currentPassword,
    newPassword,
    metaOf(req),
  );
  sendSession(res, session, 'Password changed successfully');
}
