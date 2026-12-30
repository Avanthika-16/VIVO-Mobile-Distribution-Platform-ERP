import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../prisma';
import { config } from '../config';
import { AppError } from '../utils/errors';
import { asyncHandler } from '../middleware/error';
import { authenticate } from '../middleware/auth';
import { logAudit } from '../utils/audit';
import { ensureDefaultRoles, resolveEffectivePermissions } from '../utils/permissions';

const router = Router();

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

router.post(
  '/login',
  asyncHandler(async (req, res) => {
    await ensureDefaultRoles(prisma);
    const { email, password } = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: { branch: true, custom_role: true },
    });

    if (!user || !user.is_active) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const permissions = resolveEffectivePermissions(user);
    const token = jwt.sign(
      { user_id: user.user_id, role: user.role, branch_id: user.branch_id },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
    );

    await logAudit(prisma, {
      userId: user.user_id,
      action: 'USER_LOGIN',
      entityName: 'User',
      entityId: user.user_id,
    });

    res.json({
      token,
      user: {
        user_id: user.user_id,
        name: user.name,
        email: user.email,
        role: user.role,
        custom_role_id: user.custom_role_id,
        custom_role_name: user.custom_role?.name ?? null,
        permissions,
        branch_id: user.branch_id,
        branch: {
          branch_id: user.branch.branch_id,
          name: user.branch.name,
          code: user.branch.code,
          type: user.branch.type,
        },
      },
    });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { user_id: req.user!.user_id },
      include: { branch: true, custom_role: true },
    });
    if (!user) throw new AppError('User not found', 404, 'NOT_FOUND');
    res.json({
      user_id: user.user_id,
      name: user.name,
      email: user.email,
      role: user.role,
      custom_role_id: user.custom_role_id,
      custom_role_name: user.custom_role?.name ?? null,
      permissions: resolveEffectivePermissions(user),
      branch_id: user.branch_id,
      branch: {
        branch_id: user.branch.branch_id,
        name: user.branch.name,
        code: user.branch.code,
        type: user.branch.type,
      },
    });
  })
);

router.post(
  '/logout',
  authenticate,
  asyncHandler(async (req, res) => {
    await logAudit(prisma, {
      userId: req.user!.user_id,
      action: 'USER_LOGOUT',
      entityName: 'User',
      entityId: req.user!.user_id,
    });
    res.json({ ok: true });
  })
);

export default router;
