import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createTicketBody, listTicketsQuery, updateTicketBody } from './ticket.schema';
import * as controller from './support.controller';

export const supportRouter = Router();

const view = requireAccess('support');
const edit = requireAccess('support', 'full');

supportRouter.get('/channels', view, controller.channels);
supportRouter.get('/tickets', view, validate({ query: listTicketsQuery }), controller.list);
supportRouter.get('/tickets/stats', view, controller.stats);
supportRouter.get('/tickets/:id', view, validate({ params: idParams }), controller.get);
supportRouter.post('/tickets', edit, validate({ body: createTicketBody }), controller.create);
supportRouter.patch(
  '/tickets/:id',
  edit,
  validate({ params: idParams, body: updateTicketBody }),
  controller.update,
);
supportRouter.delete('/tickets/:id', edit, validate({ params: idParams }), controller.remove);
