import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createRoleBody, updateRoleBody } from './role.schema';
import * as controller from './role.controller';

export const roleRouter = Router();

const view = requireAccess('settings');
const edit = requireAccess('settings', 'full');

roleRouter.get('/', view, controller.list);
roleRouter.get('/stats', view, controller.stats);
roleRouter.get('/:id', view, validate({ params: idParams }), controller.get);
roleRouter.post('/', edit, validate({ body: createRoleBody }), controller.create);
roleRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateRoleBody }),
  controller.update,
);
roleRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
