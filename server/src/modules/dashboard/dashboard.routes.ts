import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { requireAccess } from '../auth/auth.middleware';
import * as controller from './dashboard.controller';

export const dashboardRouter = Router();

dashboardRouter.use(requireAccess('dashboard'));

dashboardRouter.get('/', validate({ query: controller.overviewQuery }), controller.overview);
dashboardRouter.get('/sales', validate({ query: controller.salesQuery }), controller.sales);
dashboardRouter.get(
  '/user-growth',
  validate({ query: controller.growthQuery }),
  controller.userGrowth,
);
