import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import { config } from '../config';
import { AppError } from '../utils/errors';
import { prisma } from '../prisma';
import { resolveEffectivePermissions } from '../utils/permissions';

export interface AuthUser {
  user_id: string;
  email: string;
  name: string;
  role: UserRole;
  custom_role_id?: string | null;
  custom_role_name?: string | null;
  permissions: string[];
  branch_id: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      requestId?: string;
    }
  }
}

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const reqId = (req.headers['x-request-id'] as string) || `req_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);
  next();
}

export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication token required', 401, 'UNAUTHORIZED');
    }
    const token = authHeader.slice(7);
    const payload = jwt.verify(token, config.jwtSecret) as { user_id: string };
    const user = await prisma.user.findUnique({
      where: { user_id: payload.user_id },
      select: {
        user_id: true,
        email: true,
        name: true,
        role: true,
        custom_role_id: true,
        module_permissions: true,
        custom_role: { select: { name: true, permissions: true } },
        branch_id: true,
        is_active: true,
      },
    });
    if (!user || !user.is_active) {
      throw new AppError('User account inactive or not found', 401, 'UNAUTHORIZED');
    }
    req.user = {
      user_id: user.user_id,
      email: user.email,
      name: user.name,
      role: user.role,
      custom_role_id: user.custom_role_id,
      custom_role_name: user.custom_role?.name ?? null,
      permissions: resolveEffectivePermissions(user),
      branch_id: user.branch_id,
    };
    next();
  } catch (err) {
    if (err instanceof AppError) return next(err);
    next(new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN'));
  }
}

export function authorize(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!roles.includes(req.user.role)) {
      return next(
        new AppError(
          `Role ${req.user.role} is not permitted to perform this action`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}

export function requirePermission(...moduleKeys: string[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (req.user.role === UserRole.MANAGEMENT) {
      return next();
    }
    const hasAny = moduleKeys.some((k) => req.user!.permissions.includes(k));
    if (!hasAny) {
      return next(
        new AppError(
          `Missing required permission (${moduleKeys.join(' or ')})`,
          403,
          'FORBIDDEN'
        )
      );
    }
    next();
  };
}

/**
 * Ensures non-MANAGEMENT users can only operate on their assigned branch
 * (unless they are WHOLESALE/WAREHOUSE explicitly performing multi-branch view/transfer receive).
 */
export function enforceBranchAccess(req: Request, targetBranchId: string) {
  if (!req.user) throw new AppError('Unauthorized', 401, 'UNAUTHORIZED');
  if (req.user.role === UserRole.MANAGEMENT) return;
  if (req.user.branch_id !== targetBranchId) {
    throw new AppError(
      'Cross-branch access denied for your assigned role and branch',
      403,
      'BRANCH_FORBIDDEN'
    );
  }
}
