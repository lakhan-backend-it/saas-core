import { Router } from 'express';
import { authenticate } from '../../../common/middleware/authenticate';
import { resolveTenant, requireTenant } from '../../../common/middleware/resolve-tenant';
import { asyncHandler } from '../../../common/middleware/async-handler';
import { sendSuccess } from '../../../common/http/api-response';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../common/errors/app-error';
import { readPage, paginate } from '../../../common/helpers/pagination.helper';

export const usageRouter = Router();

usageRouter.use(authenticate, resolveTenant, requireTenant);

usageRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.tenant) throw AppError.badRequest('Tenant context required');
    const where = { tenantId: req.tenant.id };
    const { items, meta } = await paginate(
      readPage(req),
      () => prisma.usageRecord.count({ where }),
      ({ skip, take }) =>
        prisma.usageRecord.findMany({
          where,
          orderBy: { periodStart: 'desc' },
          skip,
          take,
        })
    );
    sendSuccess(
      res,
      {
        features: req.tenant.features,
        limits: req.tenant.limits,
        records: items,
      },
      { meta }
    );
  })
);
