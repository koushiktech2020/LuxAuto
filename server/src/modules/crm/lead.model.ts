import { Schema, Types, model } from 'mongoose';
import { createSchema } from '../../db/schema';

/** A prospective buyer moving through the sales pipeline (not yet a customer record). */
export interface ILead {
  name: string;
  car: string;
  value: number;
  note: string;
  stageId: Types.ObjectId;
  /** Order within the stage's column, lowest first. */
  position: number;
  /** Mirrors the stage's `won` kind so the stats can count without joining stages. */
  won: boolean;
  followUpAt?: Date;
}

const leadSchema = createSchema<ILead>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  car: { type: String, required: true, trim: true, maxlength: 120 },
  value: { type: Number, required: true, min: 0 },
  note: { type: String, trim: true, maxlength: 200, default: 'Added manually' },
  stageId: { type: Schema.Types.ObjectId, ref: 'Stage', required: true },
  position: { type: Number, default: 0 },
  won: { type: Boolean, default: false },
  followUpAt: Date,
});

leadSchema.index({ stageId: 1, position: 1 });
leadSchema.index({ won: 1, followUpAt: 1 });

export const Lead = model<ILead>('Lead', leadSchema);
