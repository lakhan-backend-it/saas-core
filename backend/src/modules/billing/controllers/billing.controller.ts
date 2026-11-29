import type { Request, Response } from 'express';
import { sendCreated, sendSuccess } from '../../../common/http/api-response';
import { writeAudit } from '../../../common/helpers/audit.helper';
import { readPage } from '../../../common/helpers/pagination.helper';
import { AppError } from '../../../common/errors/app-error';
import * as service from '../services/billing.service';

function tenantIdFrom(req: Request) {
  if (!req.tenant) throw AppError.badRequest('Tenant context required');
  return req.tenant.id;
}

export async function listInvoices(req: Request, res: Response) {
  const { items, meta } = await service.listInvoices(tenantIdFrom(req), readPage(req));
  sendSuccess(res, items, { meta });
}

export async function listAllInvoices(req: Request, res: Response) {
  const { items, meta } = await service.listAllInvoices(readPage(req));
  sendSuccess(res, items, { meta });
}

export async function checkout(req: Request, res: Response) {
  const tenantId = tenantIdFrom(req);
  if (!req.user) throw AppError.unauthorized();
  const result = await service.checkout({
    tenantId,
    userId: req.user.id,
    planId: req.body.planId,
  });
  await writeAudit(req, {
    action: 'billing.checkout',
    resource: 'Invoice',
    resourceId: result.invoice.id,
    tenantId,
    metadata: { planId: req.body.planId, mode: result.mode, amountCents: result.amountCents },
  });
  sendCreated(res, result);
}

export async function stripeWebhook(req: Request, res: Response) {
  const payload = Buffer.isBuffer(req.body)
    ? req.body
    : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
  const result = await service.handleStripeWebhook(payload, req.header('stripe-signature'));
  sendSuccess(res, result);
}
