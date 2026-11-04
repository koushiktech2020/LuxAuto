import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createOrderBody, listOrdersQuery, updateOrderBody } from './order.schema';
import * as controller from './order.controller';

export const orderRouter = Router();

const view = requireAccess('orders');
const edit = requireAccess('orders', 'full');

orderRouter.get('/', view, validate({ query: listOrdersQuery }), controller.list);
orderRouter.get('/stats', view, controller.stats);
orderRouter.get('/insights', view, controller.insights);
orderRouter.get('/:id', view, validate({ params: idParams }), controller.get);
orderRouter.post('/', edit, validate({ body: createOrderBody }), controller.create);
orderRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateOrderBody }),
  controller.update,
);
orderRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
