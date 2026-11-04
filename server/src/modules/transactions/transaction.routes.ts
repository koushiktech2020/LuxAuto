import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import {
  createTransactionBody,
  listTransactionsQuery,
  updateTransactionBody,
} from './transaction.schema';
import * as controller from './transaction.controller';

export const transactionRouter = Router();

const view = requireAccess('transactions');
const edit = requireAccess('transactions', 'full');

transactionRouter.get('/', view, validate({ query: listTransactionsQuery }), controller.list);
transactionRouter.get('/stats', view, controller.stats);
transactionRouter.get('/:id', view, validate({ params: idParams }), controller.get);
transactionRouter.post('/', edit, validate({ body: createTransactionBody }), controller.create);
transactionRouter.patch(
  '/:id',
  edit,
  validate({ params: idParams, body: updateTransactionBody }),
  controller.update,
);
transactionRouter.delete('/:id', edit, validate({ params: idParams }), controller.remove);
