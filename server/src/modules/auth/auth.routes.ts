import { Router } from 'express';
import { authLimiter } from '../../common/middleware/rate-limit';
import { validate } from '../../common/middleware/validate';
import { authenticate } from './auth.middleware';
import { changePasswordBody, loginBody } from './auth.schema';
import * as controller from './auth.controller';

export const authRouter = Router();

authRouter.post('/login', authLimiter, validate({ body: loginBody }), controller.login);
authRouter.post('/refresh', authLimiter, controller.refresh);
authRouter.post('/logout', controller.logout);
authRouter.get('/me', authenticate, controller.me);
authRouter.post(
  '/change-password',
  authenticate,
  authLimiter,
  validate({ body: changePasswordBody }),
  controller.changePassword,
);
