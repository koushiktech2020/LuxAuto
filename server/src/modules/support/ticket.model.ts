import { model } from 'mongoose';
import { createSchema, type Timestamps } from '../../db/schema';

export const TICKET_PRIORITIES = ['High', 'Medium', 'Low'] as const;
export const TICKET_STATUSES = ['Open', 'In progress', 'Resolved', 'Closed'] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export type TicketStatus = (typeof TICKET_STATUSES)[number];

/** Statuses that still need someone's attention. */
export const ACTIVE_TICKET_STATUSES: readonly TicketStatus[] = ['Open', 'In progress'];

export interface ITicket extends Timestamps {
  /** Human-facing number such as "#T-1043"; `id` stays the database id. */
  number: string;
  subject: string;
  requester: string;
  description?: string;
  priority: TicketPriority;
  status: TicketStatus;
  /** Set when the ticket is resolved or closed, cleared if it is reopened. */
  resolvedAt?: Date;
}

const ticketSchema = createSchema<ITicket>({
  number: { type: String, required: true },
  subject: { type: String, required: true, trim: true, maxlength: 160 },
  requester: { type: String, required: true, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 2000 },
  priority: { type: String, enum: TICKET_PRIORITIES, default: 'Medium' },
  status: { type: String, enum: TICKET_STATUSES, default: 'Open' },
  resolvedAt: Date,
});

ticketSchema.index({ number: 1 }, { unique: true });
ticketSchema.index({ status: 1, updatedAt: -1 });

export const Ticket = model<ITicket>('Ticket', ticketSchema);
