import { z } from 'zod';
import { atLeastOne, text } from '../../common/validation';
import { ACCESS_LEVELS, BADGE_TONES, MODULE_KEYS } from './permissions';

/** Access per module; modules left out count as `none`. Unknown module names are rejected. */
const access = z.partialRecord(z.enum(MODULE_KEYS), z.enum(ACCESS_LEVELS));

const fields = {
  name: text(60),
  description: z.string().trim().max(200),
  tone: z.enum(BADGE_TONES),
  access,
};

export const createRoleBody = z.strictObject({
  name: fields.name,
  description: fields.description.default(''),
  tone: fields.tone.default('info'),
  access: fields.access.default({}),
});

export const updateRoleBody = atLeastOne(fields);

export type CreateRoleBody = z.infer<typeof createRoleBody>;
export type UpdateRoleBody = z.infer<typeof updateRoleBody>;
