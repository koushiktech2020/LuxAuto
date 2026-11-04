import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, text } from '../../common/validation';
import { TICKET_PRIORITIES, TICKET_STATUSES } from './ticket.model';

const fields = {
  subject: text(160),
  requester: text(80),
  description: z.string().trim().max(2000),
  priority: z.enum(TICKET_PRIORITIES),
  status: z.enum(TICKET_STATUSES),
};

export const createTicketBody = z.strictObject({
  subject: fields.subject,
  requester: fields.requester,
  description: fields.description.optional(),
  priority: fields.priority.default('Medium'),
  status: fields.status.default('Open'),
});

export const updateTicketBody = atLeastOne(fields);

export const listTicketsQuery = listQuery({
  sortable: ['updatedAt', 'createdAt', 'number', 'subject', 'requester', 'priority', 'status'],
  defaultSort: 'updatedAt',
  filters: { status: optionalEnum(TICKET_STATUSES), priority: optionalEnum(TICKET_PRIORITIES) },
});

export type CreateTicketBody = z.infer<typeof createTicketBody>;
export type UpdateTicketBody = z.infer<typeof updateTicketBody>;
export type ListTicketsQuery = z.infer<typeof listTicketsQuery>;
