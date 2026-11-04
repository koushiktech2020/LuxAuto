import { IconName } from '@app/shared/icons/icons';
import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export const TICKET_PRIORITIES = ['High', 'Medium', 'Low'] as const;
export const TICKET_STATUSES = ['Open', 'In progress', 'Resolved', 'Closed'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** A support ticket as the API returns it. `number` is the one people quote ("#T-1042"). */
export interface Ticket {
  id: string;
  number: string;
  subject: string;
  requester: string;
  description?: string;
  priority: TicketPriority;
  status: TicketStatus;
  /** Set when the ticket was resolved or closed; absent while it is open. */
  resolvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to open or change a ticket. */
export type TicketDraft = Pick<Ticket, 'subject' | 'requester' | 'priority' | 'status'> & {
  description: string;
};

export const TICKET_COLUMNS: readonly TableColumn<Ticket>[] = [
  { key: 'subject', label: 'Ticket', type: 'title', subKey: 'number' },
  { key: 'requester', label: 'Requester', type: 'user' },
  { key: 'priority', label: 'Priority', type: 'status' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'updatedAt', label: 'Updated', type: 'relative' },
];

export const TICKET_TONES: Record<string, BadgeTone> = {
  High: 'danger',
  Medium: 'warning',
  Low: 'neutral',
  Open: 'info',
  'In progress': 'warning',
  Resolved: 'success',
  Closed: 'neutral',
};

/** A way customers can reach the team, as the API returns it. */
export interface Channel {
  id: string;
  icon: IconName;
  label: string;
  value: string;
  online: boolean;
}

/** A customer the requester field can suggest. */
export interface RequesterChoice {
  name: string;
  role: string;
}
