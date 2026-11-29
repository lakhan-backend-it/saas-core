import { randomUUID } from 'node:crypto';
import { prisma } from '../../../lib/prisma';
import { AppError } from '../../../common/errors/app-error';
import { env } from '../../../config/env';
import { paginate } from '../../../common/helpers/pagination.helper';
import type { PaginationQuery } from '../../../common/schemas/pagination.schema';
import { verifyStripeSignature } from '../../../infrastructure/billing/stripe-signature';

type Page = PaginationQuery;

export async function listInvoices(tenantId: string, page: Page) {
  const where = { tenantId };
  return paginate(
    page,
    () => prisma.invoice.count({ where }),
    ({ skip, take }) =>
      prisma.invoice.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      })
  );
}

export async function listAllInvoices(page: Page) {
  return paginate(
    page,
    () => prisma.invoice.count(),
    ({ skip, take }) =>
      prisma.invoice.findMany({
        include: { tenant: { select: { id: true, name: true, slug: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      })
  );
}

export async function checkout(input: { tenantId: string; userId: string; planId: string }) {
  const plan = await prisma.plan.findFirst({
    where: { id: input.planId, deletedAt: null, isActive: true },
  });
  if (!plan) throw AppError.notFound('Plan');

  const amountCents = plan.priceCents;
  const periodStart = new Date();
  const periodEnd = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  if (!env.STRIPE_SECRET_KEY) {
    const subscription = await prisma.subscription.upsert({
      where: { tenantId: input.tenantId },
      create: {
        tenantId: input.tenantId,
        planId: plan.id,
        status: 'ACTIVE',
        stripeCustomerId: `cus_sim_${input.tenantId.slice(-8)}`,
        stripeSubscriptionId: `sub_sim_${randomUUID()}`,
      },
      update: {
        planId: plan.id,
        status: 'ACTIVE',
        stripeSubscriptionId: `sub_sim_${randomUUID()}`,
      },
    });

    const invoice = await prisma.invoice.create({
      data: {
        tenantId: input.tenantId,
        subscriptionId: subscription.id,
        stripeInvoiceId: `in_sim_${randomUUID()}`,
        amountCents,
        currency: 'usd',
        status: 'PAID',
        periodStart,
        periodEnd,
      },
    });

    await prisma.notification.create({
      data: {
        userId: input.userId,
        tenantId: input.tenantId,
        title: 'Subscription updated',
        body: `Plan switched to ${plan.name}. Invoice ${invoice.id} marked paid at the plan price (simulated).`,
      },
    });

    return { subscription, invoice, mode: 'simulated' as const, amountCents };
  }

  const existing = await prisma.subscription.findUnique({ where: { tenantId: input.tenantId } });
  const invoice = await prisma.invoice.create({
    data: {
      tenantId: input.tenantId,
      subscriptionId: existing?.id,
      amountCents,
      currency: 'usd',
      status: 'OPEN',
      periodStart,
      periodEnd,
    },
  });

  const session = await createStripeCheckoutSession({
    planName: plan.name,
    amountCents,
    invoiceId: invoice.id,
    tenantId: input.tenantId,
    planId: plan.id,
  });

  return {
    invoice,
    mode: 'stripe' as const,
    amountCents,
    checkoutUrl: session.url,
  };
}

export async function handleStripeWebhook(payload: Buffer, signature: string | undefined) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET || env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    throw new AppError('Stripe webhook is not configured', {
      statusCode: 503,
      code: 'INTERNAL_ERROR',
    });
  }
  if (!verifyStripeSignature(payload, signature, secret)) {
    throw AppError.badRequest('Invalid Stripe signature');
  }

  const event = JSON.parse(payload.toString('utf8')) as {
    type?: string;
    data?: { object?: { id?: string; metadata?: Record<string, string> } };
  };
  const typeName = event.type;
  if (typeName !== 'checkout.session.completed' && typeName !== 'invoice.paid') {
    return { received: true, applied: false };
  }

  const metadata = event.data?.object?.metadata ?? {};
  if (!metadata.invoiceId) return { received: true, applied: false };

  const invoice = await prisma.invoice.findUnique({ where: { id: metadata.invoiceId } });
  if (!invoice) return { received: true, applied: false };
  if (invoice.status === 'PAID') return { received: true, applied: true };

  await prisma.$transaction(async (tx) => {
    await tx.invoice.update({
      where: { id: invoice.id },
      data: {
        status: 'PAID',
        stripeInvoiceId: event.data?.object?.id ?? invoice.stripeInvoiceId,
      },
    });
    if (metadata.planId) {
      await tx.subscription.upsert({
        where: { tenantId: invoice.tenantId },
        create: {
          tenantId: invoice.tenantId,
          planId: metadata.planId,
          status: 'ACTIVE',
          stripeSubscriptionId: event.data?.object?.id,
        },
        update: {
          planId: metadata.planId,
          status: 'ACTIVE',
          stripeSubscriptionId: event.data?.object?.id,
        },
      });
    }
  });

  return { received: true, applied: true };
}

async function createStripeCheckoutSession(input: {
  planName: string;
  amountCents: number;
  invoiceId: string;
  tenantId: string;
  planId: string;
}) {
  const body = new URLSearchParams({
    mode: 'payment',
    success_url: `${env.APP_URL}/app/billing?status=success`,
    cancel_url: `${env.APP_URL}/app/billing?status=cancel`,
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'usd',
    'line_items[0][price_data][unit_amount]': String(input.amountCents),
    'line_items[0][price_data][product_data][name]': input.planName,
    'metadata[invoiceId]': input.invoiceId,
    'metadata[tenantId]': input.tenantId,
    'metadata[planId]': input.planId,
  });

  const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });

  const payload = (await response.json()) as { url?: string; error?: { message?: string } };
  if (!response.ok || !payload.url) {
    throw new AppError(payload.error?.message ?? 'Stripe checkout failed', {
      statusCode: 502,
      code: 'INTERNAL_ERROR',
    });
  }
  return { url: payload.url };
}
