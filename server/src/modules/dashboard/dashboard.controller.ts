import type { Request, Response } from 'express';
import { z } from 'zod';
import { queryOf } from '../../common/http';
import { ok } from '../../common/response';
import * as service from './dashboard.service';

export const overviewQuery = z.object({
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(() => new Date().getUTCFullYear()),
  period: z.enum(['weekly', 'monthly', 'yearly']).default('monthly'),
});

export const salesQuery = overviewQuery.pick({ year: true });
export const growthQuery = overviewQuery.pick({ period: true });

type Overview = z.infer<typeof overviewQuery>;

/** Everything the dashboard page draws, in one round trip. */
export async function overview(req: Request, res: Response) {
  const { year, period } = queryOf<Overview>(req);
  const [stats, monthlySales, userGrowth, topBrands] = await Promise.all([
    service.getDashboardStats(),
    service.getMonthlySales(year),
    service.getUserGrowth(period),
    service.getTopBrands(),
  ]);
  ok(
    res,
    { stats, monthlySales, userGrowth: { period, points: userGrowth }, topBrands },
    'Dashboard fetched successfully',
  );
}

/** Separate endpoints so a chart can reload alone when its period or year changes. */
export async function sales(req: Request, res: Response) {
  ok(
    res,
    await service.getMonthlySales(queryOf<Pick<Overview, 'year'>>(req).year),
    'Monthly sales fetched successfully',
  );
}

export async function userGrowth(req: Request, res: Response) {
  const { period } = queryOf<Pick<Overview, 'period'>>(req);
  ok(
    res,
    { period, points: await service.getUserGrowth(period) },
    'User growth fetched successfully',
  );
}
