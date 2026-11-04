import { model } from 'mongoose';
import { createSchema } from '../../db/schema';

/** A way customers can reach the support team (chat, email, phone). */
export interface ISupportChannel {
  icon: string;
  label: string;
  value: string;
  online: boolean;
  order: number;
}

const channelSchema = createSchema<ISupportChannel>({
  icon: { type: String, required: true },
  label: { type: String, required: true, trim: true },
  value: { type: String, required: true, trim: true },
  online: { type: Boolean, default: true },
  order: { type: Number, default: 0 },
});

export const SupportChannel = model<ISupportChannel>('SupportChannel', channelSchema);
