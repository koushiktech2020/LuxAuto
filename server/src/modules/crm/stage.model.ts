import { model } from 'mongoose';
import { createSchema } from '../../db/schema';
import { BADGE_TONES, type BadgeTone } from '../roles/permissions';

/** `won` marks the stage where a lead counts as a sale; every other stage is still open. */
export const STAGE_KINDS = ['open', 'won'] as const;
export type StageKind = (typeof STAGE_KINDS)[number];

export interface IStage {
  name: string;
  tone: BadgeTone;
  kind: StageKind;
  /** Left-to-right position of the column on the board. */
  order: number;
}

const stageSchema = createSchema<IStage>({
  name: { type: String, required: true, trim: true, maxlength: 40 },
  tone: { type: String, enum: BADGE_TONES, default: 'info' },
  kind: { type: String, enum: STAGE_KINDS, default: 'open' },
  order: { type: Number, required: true },
});

stageSchema.index({ name: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
stageSchema.index({ order: 1 });

export const Stage = model<IStage>('Stage', stageSchema);
