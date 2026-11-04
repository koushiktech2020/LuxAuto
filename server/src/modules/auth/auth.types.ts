import type { AccessMap } from '../roles/permissions';

/** Who is calling, resolved from the access token on every request (see authenticate). */
export interface AuthContext {
  adminId: string;
  roleId: string;
  roleName: string;
  access: AccessMap;
}

/** What the client needs to know about the signed-in admin. */
export interface AdminProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  status: string;
  role: { id: string; name: string };
  access: AccessMap;
  lastLoginAt?: Date;
}
