import type { Request, Response } from 'express';
import { bodyOf } from '../../common/http';
import { ok } from '../../common/response';
import { authOf } from '../auth/auth.middleware';
import type { UpdateSettingsBody } from './settings.schema';
import * as service from './settings.service';

export async function get(req: Request, res: Response) {
  ok(res, await service.get(authOf(req).adminId), 'Settings fetched successfully');
}

export async function update(req: Request, res: Response) {
  const settings = await service.update(authOf(req), bodyOf<UpdateSettingsBody>(req));
  ok(res, settings, 'Settings saved successfully');
}
