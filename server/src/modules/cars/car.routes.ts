import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createCarBody, listCarsQuery, updateCarBody } from './car.schema';
import * as controller from './car.controller';

export const carRouter = Router();

const view = requireAccess('cars');
const edit = requireAccess('cars', 'full');

carRouter.get('/', view, validate({ query: listCarsQuery }), controller.list);
carRouter.get('/stats', view, controller.stats);
carRouter.get('/:id', view, validate({ params: idParams }), controller.get);
carRouter.post('/', edit, validate({ body: createCarBody }), controller.create);
carRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateCarBody }),
  controller.update,
);
carRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
