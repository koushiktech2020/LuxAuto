import { z } from 'zod';
import { atLeastOne, listQuery, objectId, optionalEnum, text } from '../../common/validation';
import { emailSchema, passwordSchema } from '../auth/auth.schema';
import { ADMIN_STATUSES } from './admin.model';

const fields = {
  fullName: text(80),
  email: emailSchema,
  phone: z.string().trim().max(30),
  roleId: objectId,
  status: z.enum(ADMIN_STATUSES),
};

export const createAdminBody = z.strictObject({
  fullName: fields.fullName,
  email: fields.email,
  phone: fields.phone.optional(),
  roleId: fields.roleId,
  password: passwordSchema,
  status: fields.status.default('active'),
});

export const updateAdminBody = atLeastOne({
  fullName: fields.fullName,
  phone: fields.phone,
  roleId: fields.roleId,
  status: fields.status,
});

export const resetPasswordBody = z.strictObject({ newPassword: passwordSchema });

export const listAdminsQuery = listQuery({
  sortable: ['createdAt', 'fullName', 'email', 'status', 'lastLoginAt'],
  defaultSort: 'createdAt',
  filters: {
    status: optionalEnum(ADMIN_STATUSES),
    roleId: z.preprocess((v) => (v === '' ? undefined : v), objectId.optional()),
  },
});

export type CreateAdminBody = z.infer<typeof createAdminBody>;
export type UpdateAdminBody = z.infer<typeof updateAdminBody>;
export type ResetPasswordBody = z.infer<typeof resetPasswordBody>;
export type ListAdminsQuery = z.infer<typeof listAdminsQuery>;
