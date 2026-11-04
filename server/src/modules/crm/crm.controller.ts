import type { Request, Response } from 'express';
import { bodyOf, paramOf } from '../../common/http';
import { created, done, ok } from '../../common/response';
import type { CreateLeadBody, MoveLeadBody, ReorderStagesBody, UpdateLeadBody } from './crm.schema';
import { getCrmStats } from './crm.stats';
import * as service from './crm.service';

export async function board(_req: Request, res: Response) {
  ok(res, await service.getBoard(), 'Pipeline fetched successfully');
}

export async function stats(_req: Request, res: Response) {
  ok(res, await getCrmStats(), 'CRM statistics fetched successfully');
}

export async function stages(_req: Request, res: Response) {
  ok(res, await service.listStages(), 'Pipeline stages fetched successfully');
}

export async function reorderStages(req: Request, res: Response) {
  const stages = await service.reorderStages(bodyOf<ReorderStagesBody>(req));
  ok(res, stages, 'Pipeline order saved successfully');
}

export async function createLead(req: Request, res: Response) {
  created(res, await service.createLead(bodyOf<CreateLeadBody>(req)), 'Lead created successfully');
}

export async function updateLead(req: Request, res: Response) {
  const lead = await service.updateLead(paramOf(req), bodyOf<UpdateLeadBody>(req));
  ok(res, lead, 'Lead updated successfully');
}

export async function moveLead(req: Request, res: Response) {
  const lead = await service.moveLead(paramOf(req), bodyOf<MoveLeadBody>(req));
  ok(res, lead, 'Lead moved successfully');
}

export async function removeLead(req: Request, res: Response) {
  await service.removeLead(paramOf(req));
  done(res, 'Lead deleted successfully');
}
