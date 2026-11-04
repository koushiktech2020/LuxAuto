import { Router } from 'express';
import { adminRouter } from '../modules/admins/admin.routes';
import { authenticate } from '../modules/auth/auth.middleware';
import { authRouter } from '../modules/auth/auth.routes';
import { carRouter } from '../modules/cars/car.routes';
import { contentRouter } from '../modules/content/content.routes';
import { crmRouter } from '../modules/crm/crm.routes';
import { dashboardRouter } from '../modules/dashboard/dashboard.routes';
import { notificationRouter } from '../modules/notifications/notification.routes';
import { orderRouter } from '../modules/orders/order.routes';
import { reportRouter } from '../modules/reports/report.routes';
import { roleRouter } from '../modules/roles/role.routes';
import { searchRouter } from '../modules/search/search.routes';
import { settingsRouter } from '../modules/settings/settings.routes';
import { supportRouter } from '../modules/support/support.routes';
import { transactionRouter } from '../modules/transactions/transaction.routes';
import { userRouter } from '../modules/users/user.routes';

/** Everything under /api/v1. Only /auth/login and /auth/refresh are reachable without a token. */
export const apiRouter = Router();

apiRouter.use('/auth', authRouter);

apiRouter.use(authenticate);
apiRouter.use('/dashboard', dashboardRouter);
apiRouter.use('/cars', carRouter);
apiRouter.use('/orders', orderRouter);
apiRouter.use('/users', userRouter);
apiRouter.use('/transactions', transactionRouter);
apiRouter.use('/content', contentRouter);
apiRouter.use('/crm', crmRouter);
apiRouter.use('/reports', reportRouter);
apiRouter.use('/support', supportRouter);
apiRouter.use('/roles', roleRouter);
apiRouter.use('/team', adminRouter);
apiRouter.use('/settings', settingsRouter);
apiRouter.use('/notifications', notificationRouter);
apiRouter.use('/search', searchRouter);
