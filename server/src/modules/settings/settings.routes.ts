import { Router } from 'express';
import { validate } from '../../common/middleware/validate';
import { updateSettingsBody } from './settings.schema';
import * as controller from './settings.controller';

/** Open to every signed-in admin: it is their own profile and preferences. */
export const settingsRouter = Router();

settingsRouter.get('/', controller.get);
settingsRouter.patch('/', validate({ body: updateSettingsBody }), controller.update);
