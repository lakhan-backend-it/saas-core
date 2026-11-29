import type { RequestHandler } from 'express';
import { AppError } from '../errors/app-error';
import { verifyAccessToken } from '../helpers/jwt.helper';
import { prisma } from '../../lib/prisma';

/**
 * Bearer access JWT → `req.user`.
 * Re-reads user, membership, and tenant on every request so a deactivated
 * account or workspace stops working before the access token expires.
 */
export const authenticate: RequestHandler = async (req, _res, next) => {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) {
    return next(AppError.unauthorized());
  }

  try {
    const claims = verifyAccessToken(header.slice(7));
    const user = await prisma.user.findFirst({
      where: { id: claims.sub, isActive: true, deletedAt: null },
      select: { id: true, email: true, isSuperAdmin: true },
    });
    if (!user) {
      return next(AppError.unauthorized('Account is inactive'));
    }

    let membershipRole = claims.membershipRole;
    if (claims.tenantId) {
      const tenant = await prisma.tenant.findFirst({
        where: { id: claims.tenantId, isActive: true, deletedAt: null },
        select: { id: true },
      });
      if (!tenant) {
        return next(AppError.unauthorized('Workspace is inactive'));
      }

      const membership = await prisma.tenantMembership.findFirst({
        where: { userId: user.id, tenantId: claims.tenantId, isActive: true },
        select: { role: true },
      });
      if (!membership && !user.isSuperAdmin) {
        return next(AppError.unauthorized('Membership is inactive'));
      }
      membershipRole = membership?.role ?? null;
    }

    req.user = {
      id: user.id,
      email: user.email,
      isSuperAdmin: user.isSuperAdmin,
      tenantId: claims.tenantId,
      membershipRole,
    };
    next();
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'JsonWebTokenError' || name === 'TokenExpiredError' || name === 'NotBeforeError') {
      return next(AppError.unauthorized('Invalid or expired token'));
    }
    next(err);
  }
};
