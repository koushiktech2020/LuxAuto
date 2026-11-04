import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, optionalText, text } from '../../common/validation';
import { CAR_STATUSES } from './car.model';

const fields = {
  name: text(80),
  brand: text(40),
  year: z
    .number()
    .int()
    .min(1900)
    .max(new Date().getFullYear() + 1),
  price: z.number().positive().max(1_000_000_000),
  mileage: z.number().int().min(0).max(5_000_000),
  status: z.enum(CAR_STATUSES),
  listedAt: z.coerce.date(),
};

export const createCarBody = z.strictObject({
  ...fields,
  status: fields.status.default('Available'),
  listedAt: fields.listedAt.optional(),
});

export const updateCarBody = atLeastOne(fields);

export const listCarsQuery = listQuery({
  sortable: ['listedAt', 'name', 'brand', 'year', 'price', 'mileage', 'status'],
  defaultSort: 'listedAt',
  filters: { status: optionalEnum(CAR_STATUSES), brand: optionalText(40) },
});

export type CreateCarBody = z.infer<typeof createCarBody>;
export type UpdateCarBody = z.infer<typeof updateCarBody>;
export type ListCarsQuery = z.infer<typeof listCarsQuery>;
