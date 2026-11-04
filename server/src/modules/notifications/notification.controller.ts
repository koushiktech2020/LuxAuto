import type { Request, Response } from 'express';
import { z } from 'zod';
import { paramOf, queryOf } from '../../common/http';
import { done, ok } from '../../common/response';
import { authOf } from '../auth/auth.middleware';
import * as service from './notification.service';

export const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(50).default(20) });

export async function list(req: Request, res: Response) {
  const { limit } = queryOf<z.infer<typeof listQuery>>(req);
  const { items, unread } = await service.list(authOf(req).adminId, limit);
  ok(res, items, 'Notifications fetched successfully', { meta: { unread } });
}

export async function markRead(req: Request, res: Response) {
  await service.markRead(authOf(req).adminId, paramOf(req));
  done(res, 'Notification marked as read');
}

export async function markAllRead(req: Request, res: Response) {
  await service.markAllRead(authOf(req).adminId);
  done(res, 'All notifications marked as read');
}
