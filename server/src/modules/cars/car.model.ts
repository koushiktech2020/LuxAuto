import { model } from 'mongoose';
import { createSchema } from '../../db/schema';

export const CAR_STATUSES = ['Available', 'Reserved', 'Sold', 'In Service'] as const;
export type CarStatus = (typeof CAR_STATUSES)[number];

export interface ICar {
  name: string;
  brand: string;
  year: number;
  price: number;
  mileage: number;
  status: CarStatus;
  listedAt: Date;
}

const carSchema = createSchema<ICar>({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  brand: { type: String, required: true, trim: true, maxlength: 40 },
  year: { type: Number, required: true, min: 1900 },
  price: { type: Number, required: true, min: 0 },
  mileage: { type: Number, required: true, min: 0 },
  status: { type: String, enum: CAR_STATUSES, default: 'Available' },
  listedAt: { type: Date, default: Date.now },
});

carSchema.index({ status: 1, listedAt: -1 });
carSchema.index({ brand: 1, name: 1 });

export const Car = model<ICar>('Car', carSchema);
