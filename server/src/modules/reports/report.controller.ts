import type { Request, Response } from 'express';
import { bodyOf, paramOf, queryOf } from '../../common/http';
import { created, done, ok, paged } from '../../common/response';
import { authOf } from '../auth/auth.middleware';
import type {
  CreateScheduleBody,
  DownloadQuery,
  ListSchedulesQuery,
  UpdateScheduleBody,
} from './report.schema';
import { getReportStats } from './report.stats';
import * as service from './report.service';

export async function list(_req: Request, res: Response) {
  ok(res, await service.listReports(), 'Reports fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getReportStats(), 'Report statistics fetched successfully');
}

/** The one endpoint that answers with a file instead of JSON; its errors are still JSON. */
export async function download(req: Request, res: Response) {
  const { format } = queryOf<DownloadQuery>(req);
  const file = await service.generate(paramOf(req), format, authOf(req).adminId);
  res
    .type(file.contentType)
    .attachment(file.filename)
    .set('Cache-Control', 'no-store')
    .send(file.body);
}

export async function listSchedules(req: Request, res: Response) {
  const { items, meta } = await service.listSchedules(queryOf<ListSchedulesQuery>(req));
  paged(res, items, meta, 'Schedules fetched successfully');
}

export async function createSchedule(req: Request, res: Response) {
  const schedule = await service.createSchedule(bodyOf<CreateScheduleBody>(req));
  created(res, schedule, 'Schedule created successfully');
}

export async function updateSchedule(req: Request, res: Response) {
  const schedule = await service.updateSchedule(paramOf(req), bodyOf<UpdateScheduleBody>(req));
  ok(res, schedule, 'Schedule updated successfully');
}

export async function removeSchedule(req: Request, res: Response) {
  await service.removeSchedule(paramOf(req));
  done(res, 'Schedule deleted successfully');
}
