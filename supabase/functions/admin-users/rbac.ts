export type UserRole = 'user' | 'admin' | 'super_admin';
export type UserStatus = 'active' | 'disabled';
export type AdminAction =
  | 'get_overview'
  | 'list_users'
  | 'update_role'
  | 'set_status'
  | 'delete_user';

export interface ProfileRecord {
  id: string;
  email: string | null;
  role: UserRole;
  status: UserStatus;
}

export interface AuthDecisionInput {
  actor: ProfileRecord | null;
  action: AdminAction;
  target?: ProfileRecord | null;
  nextRole?: UserRole;
  nextStatus?: UserStatus;
  activeSuperAdminCount?: number;
}

export interface AuthDecisionResult {
  allowed: boolean;
  status: number;
  code?: string;
  error?: string;
}

const VALID_ROLES: ReadonlySet<string> = new Set(['user', 'admin', 'super_admin']);
const VALID_STATUSES: ReadonlySet<string> = new Set(['active', 'disabled']);

export function authorizeAdminAction(input: AuthDecisionInput): AuthDecisionResult {
  const { actor, action, target, nextRole, nextStatus, activeSuperAdminCount = 0 } = input;

  if (!actor) {
    return { allowed: false, status: 401, code: 'UNAUTHORIZED', error: 'Authentication required.' };
  }
  if (actor.status !== 'active') {
    return { allowed: false, status: 403, code: 'ACCOUNT_DISABLED', error: 'Your account is disabled.' };
  }
  if (actor.role !== 'admin' && actor.role !== 'super_admin') {
    return { allowed: false, status: 403, code: 'FORBIDDEN_ROLE', error: 'Admin or super_admin role required.' };
  }

  if (action === 'get_overview' || action === 'list_users') {
    return { allowed: true, status: 200 };
  }

  if (!target) {
    return { allowed: false, status: 404, code: 'TARGET_NOT_FOUND', error: 'Target user not found.' };
  }
  if (target.id === actor.id) {
    return {
      allowed: false,
      status: 400,
      code: 'SELF_TARGET_FORBIDDEN',
      error: 'You cannot change your own role, disable yourself, or delete your active account here.'
    };
  }

  if (action === 'update_role') {
    if (actor.role !== 'super_admin') {
      return {
        allowed: false,
        status: 403,
        code: 'SUPER_ADMIN_ONLY',
        error: 'Only super_admin can modify user roles.'
      };
    }
    if (!nextRole || !VALID_ROLES.has(nextRole)) {
      return { allowed: false, status: 400, code: 'INVALID_ROLE', error: 'Invalid target role.' };
    }
    if (
      target.role === 'super_admin' &&
      target.status === 'active' &&
      nextRole !== 'super_admin' &&
      activeSuperAdminCount <= 1
    ) {
      return {
        allowed: false,
        status: 409,
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        error: 'Cannot demote the last active super_admin.'
      };
    }
    return { allowed: true, status: 200 };
  }

  if (action === 'set_status') {
    if (!nextStatus || !VALID_STATUSES.has(nextStatus)) {
      return { allowed: false, status: 400, code: 'INVALID_STATUS', error: 'Invalid status value.' };
    }
    if (actor.role === 'admin' && target.role !== 'user') {
      return {
        allowed: false,
        status: 403,
        code: 'ADMIN_USER_SCOPE_ONLY',
        error: 'Admins can only enable or disable standard user accounts.'
      };
    }
    if (
      target.role === 'super_admin' &&
      target.status === 'active' &&
      nextStatus === 'disabled' &&
      activeSuperAdminCount <= 1
    ) {
      return {
        allowed: false,
        status: 409,
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        error: 'Cannot disable the last active super_admin.'
      };
    }
    return { allowed: true, status: 200 };
  }

  if (action === 'delete_user') {
    if (actor.role === 'admin' && target.role !== 'user') {
      return {
        allowed: false,
        status: 403,
        code: 'ADMIN_USER_SCOPE_ONLY',
        error: 'Admins can only delete standard user accounts; deleting admins requires super_admin.'
      };
    }
    if (target.role === 'super_admin' && target.status === 'active' && activeSuperAdminCount <= 1) {
      return {
        allowed: false,
        status: 409,
        code: 'LAST_SUPER_ADMIN_PROTECTED',
        error: 'Cannot delete the last active super_admin.'
      };
    }
    return { allowed: true, status: 200 };
  }

  return { allowed: false, status: 400, code: 'UNKNOWN_ACTION', error: 'Unsupported admin action.' };
}

export function sanitizeSearchTerm(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .slice(0, 80)
    .replace(/[%_,()]/g, '');
}
