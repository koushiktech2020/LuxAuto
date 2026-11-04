import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createUserBody, listUsersQuery, updateUserBody } from './user.schema';
import * as controller from './user.controller';

export const userRouter = Router();

const view = requireAccess('users');
const edit = requireAccess('users', 'full');

userRouter.get('/', view, validate({ query: listUsersQuery }), controller.list);
userRouter.get('/stats', view, controller.stats);
userRouter.get('/:id', view, validate({ params: idParams }), controller.get);
userRouter.post('/', edit, validate({ body: createUserBody }), controller.create);
userRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateUserBody }),
  controller.update,
);
userRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
