import { notFound } from '../../common/errors';
import { paginate, searchFilter } from '../../common/pagination';
import { nextNumber } from '../../db/sequence';
import * as notifications from '../notifications/notification.service';
import { ACTIVE_TICKET_STATUSES, Ticket } from './ticket.model';
import { SupportChannel } from './channel.model';
import type { CreateTicketBody, ListTicketsQuery, UpdateTicketBody } from './ticket.schema';

export function list(query: ListTicketsQuery) {
  const { q, status, priority } = query;
  return paginate(
    Ticket,
    {
      ...searchFilter(q, ['subject', 'number', 'requester']),
      ...(status && { status }),
      ...(priority && { priority }),
    },
    query,
  );
}

export async function getById(id: string) {
  const ticket = await Ticket.findById(id);
  if (!ticket) {
    throw notFound('Ticket');
  }
  return ticket;
}

const escalated = (number: string) => ({
  kind: 'ticket' as const,
  icon: 'alert',
  title: 'Ticket escalated',
  text: `${number} was marked high priority.`,
});

export async function create(input: CreateTicketBody) {
  const ticket = await Ticket.create({
    ...input,
    number: await nextNumber('ticket'),
    resolvedAt: ACTIVE_TICKET_STATUSES.includes(input.status) ? undefined : new Date(),
  });
  if (ticket.priority === 'High') {
    await notifications.publish(escalated(ticket.number));
  }
  return ticket;
}

export async function update(id: string, patch: UpdateTicketBody) {
  const ticket = await getById(id);
  const wasHigh = ticket.priority === 'High';

  ticket.set(patch);
  if (patch.status) {
    // Resolution time is measured from here, so reopening a ticket clears it.
    if (ACTIVE_TICKET_STATUSES.includes(patch.status)) {
      ticket.resolvedAt = undefined;
    } else if (!ticket.resolvedAt) {
      ticket.resolvedAt = new Date();
    }
  }
  await ticket.save();

  if (!wasHigh && ticket.priority === 'High') {
    await notifications.publish(escalated(ticket.number));
  }
  return ticket;
}

export async function remove(id: string): Promise<void> {
  const ticket = await Ticket.findByIdAndDelete(id);
  if (!ticket) {
    throw notFound('Ticket');
  }
}

export const listChannels = () => SupportChannel.find().sort({ order: 1 });
