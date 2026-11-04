import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import {
  createAdminBody,
  listAdminsQuery,
  resetPasswordBody,
  updateAdminBody,
} from './admin.schema';
import * as controller from './admin.controller';

/** Team members who can sign in. Managed together with roles, under "Settings & Roles". */
export const adminRouter = Router();

const view = requireAccess('settings');
const edit = requireAccess('settings', 'full');

adminRouter.get('/', view, validate({ query: listAdminsQuery }), controller.list);
adminRouter.get('/:id', view, validate({ params: idParams }), controller.get);
adminRouter.post('/', edit, validate({ body: createAdminBody }), controller.create);
adminRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateAdminBody }),
  controller.update,
);
adminRouter.post(
  '/:id/reset-password',
  edit,
  validate({ params: idParams, body: resetPasswordBody }),
  controller.resetPassword,
);
adminRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
