import { notFound, validationError } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { nextNumber } from '../../db/sequence';
import * as notifications from '../notifications/notification.service';
import { OUTGOING_TYPES, Transaction, type TransactionType } from './transaction.model';
import type {
  CreateTransactionBody,
  ListTransactionsQuery,
  UpdateTransactionBody,
} from './transaction.schema';

export function list(query: ListTransactionsQuery) {
  const { q, status, type, method } = query;
  return paginate(
    Transaction,
    {
      ...searchFilter(q, ['reference', 'party', 'type']),
      ...(status && { status }),
      ...(type && { type }),
      ...(method && { method }),
    },
    query,
  );
}

export async function getById(id: string) {
  const transaction = await Transaction.findById(id);
  if (!transaction) {
    throw notFound('Transaction');
  }
  return transaction;
}

/** Refunds and commissions are money going out (negative); everything else comes in. */
function assertSignMatchesType(type: TransactionType, amount: number): void {
  const outgoing = OUTGOING_TYPES.includes(type);
  if (outgoing !== amount < 0) {
    throw validationError('Request validation failed', [
      {
        path: 'body.amount',
        message: outgoing
          ? `${type} amounts must be negative (money going out)`
          : `${type} amounts must be positive (money coming in)`,
      },
    ]);
  }
}

export async function create(input: CreateTransactionBody) {
  assertSignMatchesType(input.type, input.amount);
  const transaction = await Transaction.create({
    ...input,
    reference: await nextNumber('transaction'),
  });

  if (transaction.status === 'Completed' && transaction.amount > 0) {
    await notifications.publish({
      kind: 'payment',
      icon: 'dollar',
      title: 'Payment received',
      text: `${transaction.amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} ${transaction.type.toLowerCase()} from ${transaction.party} was confirmed.`,
    });
  }
  return transaction;
}

export async function update(id: string, patch: UpdateTransactionBody) {
  const transaction = await getById(id);
  assertSignMatchesType(patch.type ?? transaction.type, patch.amount ?? transaction.amount);

  transaction.set(patch);
  await transaction.save();
  return transaction;
}

export async function remove(id: string): Promise<void> {
  const transaction = await Transaction.findByIdAndDelete(id);
  if (!transaction) {
    throw notFound('Transaction');
  }
}
