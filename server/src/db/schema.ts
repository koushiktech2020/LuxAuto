import { Schema, type SchemaDefinition, type SchemaOptions } from 'mongoose';

/**
 * API contract: clients get `id`, never `_id` or `__v`. Every schema is built through
 * `createSchema`, so the rule holds for documents, populated refs and sub-documents alike.
 * Fields listed in `hidden` (password hashes...) never appear in JSON, even on a fresh document.
 */
function jsonOptions(hidden: readonly string[]) {
  return {
    virtuals: true,
    versionKey: false,
    transform(_doc: unknown, ret: Record<string, unknown>) {
      delete ret['_id'];
      for (const field of hidden) {
        delete ret[field];
      }
      return ret;
    },
  };
}

/** Added by Mongoose to every document; extend a model interface with it to read them. */
export interface Timestamps {
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * `T` is the plain document shape (the `I...` interface next to each model). Mongoose's own
 * generics over `T` are deeply nested, so the schema is built untyped and typed once here.
 */
export function createSchema<T>(
  definition: SchemaDefinition<T>,
  options: { hidden?: readonly string[] } = {},
): Schema<T> {
  const json = jsonOptions(options.hidden ?? []);
  const schemaOptions: SchemaOptions = { timestamps: true, toJSON: json, toObject: json };
  return new Schema(definition as SchemaDefinition, schemaOptions) as unknown as Schema<T>;
}
