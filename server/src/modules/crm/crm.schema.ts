import { z } from 'zod';
import { atLeastOne, objectId, text } from '../../common/validation';

const leadFields = {
  name: text(80),
  car: text(120),
  value: z.number().min(0).max(1_000_000_000),
  note: z.string().trim().max(200),
  stageId: objectId,
  followUpAt: z.coerce.date().nullable(),
};

export const createLeadBody = z.strictObject({
  name: leadFields.name,
  car: leadFields.car,
  value: leadFields.value,
  // A blank note falls back to the default, like the form does.
  note: leadFields.note.optional(),
  // Left out, the lead lands in the first column.
  stageId: leadFields.stageId.optional(),
  followUpAt: leadFields.followUpAt.optional(),
});

export const updateLeadBody = atLeastOne(leadFields);

export const moveLeadBody = z.strictObject({
  stageId: objectId,
  /** Position among the destination column's other leads, 0 = top. */
  index: z.number().int().min(0).max(10_000),
});

export const reorderStagesBody = z.strictObject({
  stageIds: z
    .array(objectId)
    .min(1)
    .refine((ids) => new Set(ids).size === ids.length, 'Stage ids must be unique'),
});

export type CreateLeadBody = z.infer<typeof createLeadBody>;
export type UpdateLeadBody = z.infer<typeof updateLeadBody>;
export type MoveLeadBody = z.infer<typeof moveLeadBody>;
export type ReorderStagesBody = z.infer<typeof reorderStagesBody>;
