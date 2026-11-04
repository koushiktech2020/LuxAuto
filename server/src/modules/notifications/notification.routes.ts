import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import * as controller from './notification.controller';

/** Open to every signed-in admin; the router is mounted behind `authenticate`. */
export const notificationRouter = Router();

notificationRouter.get('/', validate({ query: controller.listQuery }), controller.list);
notificationRouter.post('/read-all', controller.markAllRead);
notificationRouter.patch('/:id/read', validate({ params: idParams }), controller.markRead);
