import { Car } from '../cars/car.model';
import { Lead } from '../crm/lead.model';
import { Stage } from '../crm/stage.model';
import { Order } from '../orders/order.model';
import { Ticket } from '../support/ticket.model';
import { Transaction } from '../transactions/transaction.model';
import { User } from '../users/user.model';
import type { ReportKey } from './report.model';

export interface Column {
  key: string;
  label: string;
}

export interface ReportSource {
  columns: Column[];
  rows(): PromiseLike<readonly object[]>;
}

/** Hard ceiling so one report cannot pull a whole collection into memory. */
const MAX_ROWS = 50_000;

/** What each report contains. Rows are plain objects, so database ids never reach the file. */
export const REPORT_SOURCES: Record<ReportKey, ReportSource> = {
  sales: {
    columns: [
      { key: 'number', label: 'Order' },
      { key: 'customerName', label: 'Customer' },
      { key: 'carLabel', label: 'Car' },
      { key: 'amount', label: 'Amount' },
      { key: 'payment', label: 'Payment' },
      { key: 'channel', label: 'Channel' },
      { key: 'status', label: 'Status' },
      { key: 'orderedAt', label: 'Ordered' },
    ],
    rows: () => Order.find().sort({ orderedAt: -1 }).limit(MAX_ROWS).lean(),
  },
  inventory: {
    columns: [
      { key: 'brand', label: 'Brand' },
      { key: 'name', label: 'Car' },
      { key: 'year', label: 'Year' },
      { key: 'price', label: 'Price' },
      { key: 'mileage', label: 'Mileage (km)' },
      { key: 'status', label: 'Status' },
      { key: 'listedAt', label: 'Listed' },
    ],
    rows: () => Car.find().sort({ listedAt: -1 }).limit(MAX_ROWS).lean(),
  },
  customers: {
    columns: [
      { key: 'name', label: 'Name' },
      { key: 'email', label: 'Email' },
      { key: 'role', label: 'Role' },
      { key: 'status', label: 'Status' },
      { key: 'createdAt', label: 'Joined' },
      { key: 'lastActiveAt', label: 'Last active' },
    ],
    rows: () => User.find().sort({ createdAt: -1 }).limit(MAX_ROWS).lean(),
  },
  revenue: {
    columns: [
      { key: 'reference', label: 'Transaction' },
      { key: 'type', label: 'Type' },
      { key: 'party', label: 'Customer' },
      { key: 'method', label: 'Method' },
      { key: 'amount', label: 'Amount' },
      { key: 'status', label: 'Status' },
      { key: 'occurredAt', label: 'Date' },
    ],
    rows: () => Transaction.find().sort({ occurredAt: -1 }).limit(MAX_ROWS).lean(),
  },
  leads: {
    columns: [
      { key: 'name', label: 'Lead' },
      { key: 'car', label: 'Car' },
      { key: 'value', label: 'Value' },
      { key: 'stage', label: 'Stage' },
      { key: 'note', label: 'Note' },
      { key: 'createdAt', label: 'Created' },
    ],
    async rows() {
      const [stages, leads] = await Promise.all([
        Stage.find().lean(),
        Lead.find().sort({ createdAt: -1 }).limit(MAX_ROWS).lean(),
      ]);
      const names = new Map(stages.map((stage) => [stage._id.toString(), stage.name]));
      return leads.map((lead) => ({ ...lead, stage: names.get(lead.stageId.toString()) ?? '' }));
    },
  },
  support: {
    columns: [
      { key: 'number', label: 'Ticket' },
      { key: 'subject', label: 'Subject' },
      { key: 'requester', label: 'Requester' },
      { key: 'priority', label: 'Priority' },
      { key: 'status', label: 'Status' },
      { key: 'createdAt', label: 'Opened' },
      { key: 'resolvedAt', label: 'Resolved' },
    ],
    rows: () => Ticket.find().sort({ createdAt: -1 }).limit(MAX_ROWS).lean(),
  },
};
