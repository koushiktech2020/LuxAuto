import { AccessMap, AdminProfile, ModuleKey } from '@app/core/auth/auth.models';

const MODULES: ModuleKey[] = [
  'dashboard',
  'cars',
  'orders',
  'users',
  'transactions',
  'content',
  'crm',
  'reports',
  'support',
  'settings',
];

/** An access map where every module has the same level, with optional exceptions. */
export function accessMap(
  level: 'none' | 'view' | 'full',
  overrides: Partial<AccessMap> = {},
): AccessMap {
  return {
    ...(Object.fromEntries(MODULES.map((key) => [key, level])) as AccessMap),
    ...overrides,
  };
}

/** A signed-in team member for tests; by default a Super Admin who may do everything. */
export function fullAccessAdmin(overrides: Partial<AdminProfile> = {}): AdminProfile {
  return {
    id: 'a1b2c3d4e5f6a1b2c3d4e5f6',
    fullName: 'Admin Panel',
    email: 'admin@luxauto.example',
    status: 'active',
    role: { id: 'r1r2r3r4r5r6r1r2r3r4r5r6', name: 'Super Admin' },
    access: accessMap('full'),
    ...overrides,
  };
}

/** A success response in the API's one shape (what `HttpTestingController.flush` should receive). */
export function successBody<T>(data: T, message = 'OK', meta: Record<string, unknown> = {}) {
  return {
    success: true,
    statusCode: 200,
    message,
    data,
    meta: { requestId: 'test-request', timestamp: '2026-01-01T00:00:00.000Z', ...meta },
    error: null,
  };
}

/** A failure in the same shape: `data` is null and `error` carries the stable code. */
export function errorBody(
  code: string,
  message = 'Something failed',
  statusCode = 401,
  details: unknown = null,
) {
  return {
    success: false,
    statusCode,
    message,
    data: null,
    meta: { requestId: 'test-request', timestamp: '2026-01-01T00:00:00.000Z' },
    error: { code, details },
  };
}
