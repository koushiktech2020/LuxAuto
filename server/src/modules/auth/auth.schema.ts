import { z } from 'zod';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** bcrypt only reads the first 72 bytes, so longer passwords would silently be cut. */
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .refine((value) => Buffer.byteLength(value) <= 72, 'Use at most 72 bytes')
  .refine((value) => /[A-Za-z]/.test(value) && /\d/.test(value), 'Use letters and numbers');

export const loginBody = z
  .object({ email: emailSchema, password: z.string().min(1).max(200) })
  .strict();

export const changePasswordBody = z
  .object({ currentPassword: z.string().min(1).max(200), newPassword: passwordSchema })
  .strict()
  .refine((value) => value.currentPassword !== value.newPassword, {
    path: ['newPassword'],
    message: 'The new password must differ from the current one',
  });

export type LoginBody = z.infer<typeof loginBody>;
export type ChangePasswordBody = z.infer<typeof changePasswordBody>;
