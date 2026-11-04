import type { AuthContext } from '../modules/auth/auth.types';

declare global {
  namespace Express {
    interface Request {
      /** Set by `authenticate`; absent on public routes. */
      auth?: AuthContext;
    }
  }
}

export {};
