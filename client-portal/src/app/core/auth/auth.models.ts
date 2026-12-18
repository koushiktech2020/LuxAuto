/** The areas a role can be given access to; mirrors the server's permission matrix. */
export type ModuleKey =
  | 'dashboard'
  | 'cars'
  | 'orders'
  | 'users'
  | 'transactions'
  | 'content'
  | 'crm'
  | 'reports'
  | 'support'
  | 'settings';

export type Access = 'none' | 'view' | 'full';

export type AccessMap = Record<ModuleKey, Access>;

/** The signed-in team member, as returned by login, refresh and `GET /auth/me`. */
export interface AdminProfile {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  status: string;
  role: { id: string; name: string };
  access: AccessMap;
  lastLoginAt?: string;
}

/** What login, refresh and change-password answer with (the refresh token travels as a cookie). */
export interface SessionResponse {
  accessToken: string;
  /** Access token lifetime in seconds. */
  expiresIn: number;
  admin: AdminProfile;
}
