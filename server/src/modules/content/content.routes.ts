import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createContentBody, listContentQuery, updateContentBody } from './content.schema';
import * as controller from './content.controller';

export const contentRouter = Router();

const view = requireAccess('content');
const edit = requireAccess('content', 'full');

contentRouter.get('/', view, validate({ query: listContentQuery }), controller.list);
contentRouter.get('/stats', view, controller.stats);
contentRouter.get('/insights', view, controller.insights);
contentRouter.get('/:id', view, validate({ params: idParams }), controller.get);
contentRouter.post('/', edit, validate({ body: createContentBody }), controller.create);
contentRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateContentBody }),
  controller.update,
);
contentRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
