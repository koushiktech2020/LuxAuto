import { rateLimit } from 'express-rate-limit';
import { env } from '../../config/env';
import { fail } from '../response';

const limiter = (windowMinutes: number, limit: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * 60_000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // Tests hammer the same endpoints from one address.
    skip: () => env.isTest,
    handler: (_req, res) => {
      fail(res, 429, 'TOO_MANY_REQUESTS', message);
    },
  });

/** Generous ceiling for the whole API, mostly a guard against runaway scripts. */
export const apiLimiter = limiter(15, 600, 'Too many requests, please slow down');

/** Tight limit on credential endpoints to make password guessing impractical. */
export const authLimiter = limiter(15, 20, 'Too many attempts, please try again later');
