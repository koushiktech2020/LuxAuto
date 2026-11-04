import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, text } from '../../common/validation';
import { TRANSACTION_METHODS, TRANSACTION_STATUSES, TRANSACTION_TYPES } from './transaction.model';

const fields = {
  type: z.enum(TRANSACTION_TYPES),
  party: text(80),
  method: z.enum(TRANSACTION_METHODS),
  // The sign must match the type; that needs the stored type too, so the service checks it.
  amount: z.number().refine((value) => value !== 0, 'Amount cannot be zero'),
  status: z.enum(TRANSACTION_STATUSES),
  occurredAt: z.coerce.date(),
};

export const createTransactionBody = z.strictObject({
  ...fields,
  status: fields.status.default('Pending'),
  occurredAt: fields.occurredAt.optional(),
});

export const updateTransactionBody = atLeastOne(fields);

export const listTransactionsQuery = listQuery({
  sortable: ['occurredAt', 'reference', 'type', 'party', 'method', 'amount', 'status'],
  defaultSort: 'occurredAt',
  filters: {
    status: optionalEnum(TRANSACTION_STATUSES),
    type: optionalEnum(TRANSACTION_TYPES),
    method: optionalEnum(TRANSACTION_METHODS),
  },
});

export type CreateTransactionBody = z.infer<typeof createTransactionBody>;
export type UpdateTransactionBody = z.infer<typeof updateTransactionBody>;
export type ListTransactionsQuery = z.infer<typeof listTransactionsQuery>;
