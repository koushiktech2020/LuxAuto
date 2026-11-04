import type { Request } from 'express';
import { badRequest } from './errors';

/*
 * Handlers run after `validate`, so body and query already match their zod schema. These
 * helpers say so in the type system instead of scattering casts through every controller.
 */

export const bodyOf = <T>(req: Request): T => req.body as T;

export const queryOf = <T>(req: Request): T => req.query as unknown as T;

/** A route parameter, already checked to be an id by `validate({ params: idParams })`. */
export function paramOf(req: Request, name = 'id'): string {
  const value = req.params[name];
  if (typeof value !== 'string') {
    throw badRequest(`Missing route parameter "${name}"`);
  }
  return value;
}
