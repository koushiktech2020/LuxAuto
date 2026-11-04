import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import type { CreateTicketBody, ListTicketsQuery, UpdateTicketBody } from './ticket.schema';
import { getTicketStats } from './ticket.stats';
import * as service from './ticket.service';

export async function list(req: Request, res: Response) {
  const { items, meta } = await service.list(queryOf<ListTicketsQuery>(req));
  paged(res, items, meta, 'Tickets fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getTicketStats(), 'Ticket statistics fetched successfully');
}

export async function channels(_req: Request, res: Response) {
  ok(res, await service.listChannels(), 'Support channels fetched successfully');
}

export async function get(req: Request, res: Response) {
  ok(res, await service.getById(paramOf(req)), 'Ticket fetched successfully');
}

export async function create(req: Request, res: Response) {
  created(res, await service.create(bodyOf<CreateTicketBody>(req)), 'Ticket created successfully');
}

export async function update(req: Request, res: Response) {
  const ticket = await service.update(paramOf(req), bodyOf<UpdateTicketBody>(req));
  ok(res, ticket, 'Ticket updated successfully');
}

export async function remove(req: Request, res: Response) {
  await service.remove(paramOf(req));
  done(res, 'Ticket deleted successfully');
}
