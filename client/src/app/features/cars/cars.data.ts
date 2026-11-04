import { BadgeTone } from '@app/shared/ui/badge/badge';
import { TableColumn } from '@app/shared/ui/data-table/data-table';

export const CAR_STATUSES = ['Available', 'Reserved', 'Sold', 'In Service'] as const;
export type CarStatus = (typeof CAR_STATUSES)[number];

/** A car as the API returns it. Dates are ISO strings; the table formats them. */
export interface Car {
  id: string;
  name: string;
  brand: string;
  year: number;
  price: number;
  mileage: number;
  status: CarStatus;
  listedAt: string;
  createdAt: string;
  updatedAt: string;
}

/** What the form collects, and what is sent to create or change a car. */
export type CarDraft = Pick<Car, 'name' | 'brand' | 'year' | 'price' | 'mileage' | 'status'>;

export const CAR_COLUMNS: readonly TableColumn<Car>[] = [
  { key: 'name', label: 'Car', type: 'title', subKey: 'brand' },
  { key: 'year', label: 'Year' },
  { key: 'price', label: 'Price', type: 'currency' },
  { key: 'mileage', label: 'Mileage (km)', type: 'number' },
  { key: 'status', label: 'Status', type: 'status' },
  { key: 'listedAt', label: 'Listed', type: 'date' },
];

export const CAR_TONES: Record<string, BadgeTone> = {
  Available: 'success',
  Reserved: 'warning',
  Sold: 'neutral',
  'In Service': 'info',
};

/** Brands offered as suggestions in the form, besides the ones already in the inventory. */
export const COMMON_BRANDS: readonly string[] = [
  'Aston Martin',
  'Audi',
  'Bentley',
  'BMW',
  'Bugatti',
  'Ferrari',
  'Lamborghini',
  'Maserati',
  'McLaren',
  'Mercedes-Benz',
  'Porsche',
  'Rolls-Royce',
];
