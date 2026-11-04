import { Router } from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import { queryOf } from '../../common/http';
import { ok } from '../../common/response';
import { validate } from '../../common/middleware/validate';
import { authOf } from '../auth/auth.middleware';
import { searchEverything } from './search.service';

const searchQuery = z.object({ q: z.string().trim().min(2).max(100) });

/** Global search box in the header. Results are limited to what the caller may view. */
export const searchRouter = Router();

searchRouter.get('/', validate({ query: searchQuery }), async (req: Request, res: Response) => {
  const { q } = queryOf<z.infer<typeof searchQuery>>(req);
  ok(res, await searchEverything(q, authOf(req).access), 'Search completed successfully');
});
