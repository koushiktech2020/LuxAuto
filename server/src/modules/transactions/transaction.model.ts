import { model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const TRANSACTION_TYPES = ['Purchase', 'Deposit', 'Refund', 'Commission'] as const;
export const TRANSACTION_METHODS = ['Card', 'Bank transfer', 'Wire'] as const;
export const TRANSACTION_STATUSES = ['Completed', 'Pending', 'Failed'] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type TransactionMethod = (typeof TRANSACTION_METHODS)[number];
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];

/** Types where money leaves the business; their amounts are stored as negative numbers. */
export const OUTGOING_TYPES: readonly TransactionType[] = ['Refund', 'Commission'];

export interface ITransaction {
  /** Human-facing number such as "TXN-90822"; `id` stays the database id. */
  reference: string;
  type: TransactionType;
  party: string;
  method: TransactionMethod;
  amount: number;
  status: TransactionStatus;
  occurredAt: Date;
}

const transactionSchema = createSchema<ITransaction>({
  reference: { type: String, required: true },
  type: { type: String, enum: TRANSACTION_TYPES, required: true },
  party: { type: String, required: true, trim: true, maxlength: 80 },
  method: { type: String, enum: TRANSACTION_METHODS, required: true },
  amount: { type: Number, required: true },
  status: { type: String, enum: TRANSACTION_STATUSES, default: 'Pending' },
  occurredAt: { type: Date, default: Date.now },
});

transactionSchema.index({ reference: 1 }, { unique: true });
transactionSchema.index({ status: 1, occurredAt: -1 });

export const Transaction = model<ITransaction>('Transaction', transactionSchema);
