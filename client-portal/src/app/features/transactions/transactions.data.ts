import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export const TRANSACTION_STATUSES = ['Completed', 'Pending', 'Failed'] as const;
export const TRANSACTION_TYPES = ['Purchase', 'Deposit', 'Refund', 'Commission'] as const;
export const TRANSACTION_METHODS = ['Card', 'Bank transfer', 'Wire'] as const;
export type TransactionStatus = (typeof TRANSACTION_STATUSES)[number];
export type TransactionType = (typeof TRANSACTION_TYPES)[number];
export type TransactionMethod = (typeof TRANSACTION_METHODS)[number];

/**
 * A payment as the API returns it. `id` is the database id; `reference` ("TXN-90822") is what
 * people quote. Dates are ISO strings.
 */
export interface Transaction {
  id: string;
  reference: string;
  type: TransactionType;
  party: string;
  method: TransactionMethod;
  /** Negative for money going out (refunds, commissions). */
  amount: number;
  status: TransactionStatus;
  occurredAt: string;
  createdAt: string;
  updatedAt: string;
}

export const TRANSACTION_COLUMNS: readonly TableColumn<Transaction>[] = [
  { key: 'reference', label: 'Transaction', type: 'title', subKey: 'type' },
  { key: 'party', label: 'Customer', type: 'user' },
  { key: 'method', label: 'Method', type: 'muted' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'end' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'occurredAt', label: 'Date', type: 'date' },
];

export const TRANSACTION_TONES: Record<string, BadgeTone> = {
  Completed: 'success',
  Pending: 'warning',
  Failed: 'danger',
};
