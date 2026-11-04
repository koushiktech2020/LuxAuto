import { Schema, model } from 'mongoose';

interface ICounter {
  _id: string;
  seq: number;
}

const counterSchema = new Schema<ICounter>({ _id: String, seq: { type: Number, default: 0 } });
export const Counter = model<ICounter>('Counter', counterSchema);

/** Business numbers shown to people ("#ORD-2042"), kept apart from database ids. */
const SEQUENCES = {
  order: { base: 2000, format: (n: number) => `#ORD-${n}` },
  transaction: { base: 90_000, format: (n: number) => `TXN-${n}` },
  ticket: { base: 1000, format: (n: number) => `#T-${n}` },
} as const;

export type SequenceName = keyof typeof SEQUENCES;

/** Atomically takes the next number of a sequence, e.g. `#ORD-2042`. */
export async function nextNumber(name: SequenceName): Promise<string> {
  const counter = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  const { base, format } = SEQUENCES[name];
  return format(base + (counter?.seq ?? 1));
}

/** Makes sure the next number is past `value` (used after importing or seeding records). */
export async function ensureSequenceAtLeast(name: SequenceName, value: number): Promise<void> {
  await Counter.updateOne(
    { _id: name },
    { $max: { seq: value - SEQUENCES[name].base } },
    { upsert: true },
  );
}
