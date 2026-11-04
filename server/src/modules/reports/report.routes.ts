import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import {
  createScheduleBody,
  downloadQuery,
  listSchedulesQuery,
  updateScheduleBody,
} from './report.schema';
import * as controller from './report.controller';

export const reportRouter = Router();

const view = requireAccess('reports');
const edit = requireAccess('reports', 'full');

reportRouter.get('/', view, controller.list);
reportRouter.get('/stats', view, controller.stats);

reportRouter.get(
  '/schedules',
  view,
  validate({ query: listSchedulesQuery }),
  controller.listSchedules,
);
reportRouter.post(
  '/schedules',
  edit,
  validate({ body: createScheduleBody }),
  controller.createSchedule,
);
reportRouter.patch(
  '/schedules/:id',
  edit,
  validate({ params: idParams, body: updateScheduleBody }),
  controller.updateSchedule,
);
reportRouter.delete(
  '/schedules/:id',
  edit,
  validate({ params: idParams }),
  controller.removeSchedule,
);

// Anyone who can see reports can download them; each download is logged as a run.
reportRouter.get(
  '/:id/download',
  view,
  validate({ params: idParams, query: downloadQuery }),
  controller.download,
);
