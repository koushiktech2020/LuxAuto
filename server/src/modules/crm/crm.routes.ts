import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { idParams } from '../../common/validation';
import { requireAccess } from '../auth/auth.middleware';
import { createLeadBody, moveLeadBody, reorderStagesBody, updateLeadBody } from './crm.schema';
import * as controller from './crm.controller';

export const crmRouter = Router();

const view = requireAccess('crm');
const edit = requireAccess('crm', 'full');

crmRouter.get('/board', view, controller.board);
crmRouter.get('/stats', view, controller.stats);

crmRouter.get('/stages', view, controller.stages);
crmRouter.put(
  '/stages/order',
  edit,
  validate({ body: reorderStagesBody }),
  controller.reorderStages,
);

crmRouter.post('/leads', edit, validate({ body: createLeadBody }), controller.createLead);
crmRouter.patch(
  '/leads/:id',
  edit,
  validate({ params: idParams, body: updateLeadBody }),
  controller.updateLead,
);
crmRouter.patch(
  '/leads/:id/move',
  edit,
  validate({ params: idParams, body: moveLeadBody }),
  controller.moveLead,
);
crmRouter.delete('/leads/:id', edit, validate({ params: idParams }), controller.removeLead);
