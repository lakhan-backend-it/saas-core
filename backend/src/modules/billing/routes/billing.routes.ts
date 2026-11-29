import { Router } from 'express';
import { authenticate } from '../../../common/middleware/authenticate';
import { requireRoles } from '../../../common/middleware/require-roles';
import { resolveTenant, requireTenant } from '../../../common/middleware/resolve-tenant';
import { validate } from '../../../common/middleware/validate.middleware';
import { asyncHandler } from '../../../common/middleware/async-handler';
import { checkoutSchema } from '../schemas/checkout.schema';
import * as ctrl from '../controllers/billing.controller';

export const billingRouter = Router();

billingRouter.post('/webhooks/stripe', asyncHandler(ctrl.stripeWebhook));

billingRouter.get(
  '/invoices',
  authenticate,
  resolveTenant,
  requireTenant,
  asyncHandler(ctrl.listInvoices)
);

billingRouter.post(
  '/checkout',
  authenticate,
  resolveTenant,
  requireTenant,
  requireRoles({ roles: ['TENANT_ADMIN'], superAdmin: true }),
  validate({ body: checkoutSchema }),
  asyncHandler(ctrl.checkout)
);

billingRouter.get(
  '/admin/invoices',
  authenticate,
  requireRoles({ superAdmin: true }),
  asyncHandler(ctrl.listAllInvoices)
);
