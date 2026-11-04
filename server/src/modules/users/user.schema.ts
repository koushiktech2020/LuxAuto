import { z } from 'zod';
import { atLeastOne, listQuery, optionalEnum, text } from '../../common/validation';
import { emailSchema } from '../auth/auth.schema';
import { USER_ROLES, USER_STATUSES } from './user.model';

const fields = {
  name: text(80),
  email: emailSchema,
  role: z.enum(USER_ROLES),
  status: z.enum(USER_STATUSES),
};

export const createUserBody = z.strictObject({
  ...fields,
  role: fields.role.default('Buyer'),
  status: fields.status.default('Active'),
});

export const updateUserBody = atLeastOne(fields);

export const listUsersQuery = listQuery({
  sortable: ['createdAt', 'name', 'email', 'role', 'status', 'lastActiveAt'],
  defaultSort: 'createdAt',
  filters: { status: optionalEnum(USER_STATUSES), role: optionalEnum(USER_ROLES) },
});

export type CreateUserBody = z.infer<typeof createUserBody>;
export type UpdateUserBody = z.infer<typeof updateUserBody>;
export type ListUsersQuery = z.infer<typeof listUsersQuery>;
