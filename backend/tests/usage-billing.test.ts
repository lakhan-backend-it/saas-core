import { describe, expect, it } from 'vitest';
import { api, auth, loginAs } from './helpers/http';
import { signStripePayload } from '../src/infrastructure/billing/stripe-signature';

describe('usage + billing', () => {
  it('returns usage summary for tenant admin', async () => {
    const session = await loginAs('admin@acme-free.local', 'TenantAdmin1!');
    const res = await api().get('/api/v1/usage').set(auth(session.accessToken));
    expect(res.status).toBe(200);
    expect(res.body.data).toBeTruthy();
  });

  it('lists invoices for tenant', async () => {
    const session = await loginAs('admin@globex-pro.local', 'TenantAdmin1!');
    const res = await api()
      .get('/api/v1/billing/invoices')
      .set(auth(session.accessToken));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta.page).toBe(1);
    expect(res.body.meta).toHaveProperty('nextPage');
  });

  it('simulates checkout to change plan', async () => {
    const stamp = Date.now();
    const reg = await api()
      .post('/api/v1/auth/register')
      .send({
        email: `bill_${stamp}@example.com`,
        password: 'Password1',
        fullName: 'Bill User',
        tenantName: `Bill WS ${stamp}`,
      });
    expect(reg.status).toBe(201);
    const token = reg.body.data.accessToken as string;

    const catalog = await api().get('/api/v1/plans/catalog').set(auth(token));
    expect(catalog.status).toBe(200);
    const pro = (
      catalog.body.data as Array<{ id: string; code: string; priceCents: number }>
    ).find((p) => p.code === 'pro');
    expect(pro).toBeTruthy();

    const rejected = await api()
      .post('/api/v1/billing/checkout')
      .set(auth(token))
      .send({ planId: pro!.id, amountCents: 1 });
    expect(rejected.status).toBe(400);

    const checkout = await api()
      .post('/api/v1/billing/checkout')
      .set(auth(token))
      .send({ planId: pro!.id });
    expect(checkout.status).toBe(201);
    expect(checkout.body.data.invoice.amountCents).toBe(pro!.priceCents);
    expect(checkout.body.data.mode).toBe('simulated');
  });

  it('accepts a signed Stripe webhook and rejects a bad signature', async () => {
    process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_secret_for_signature_check';
    const payload = JSON.stringify({
      id: 'evt_test',
      type: 'checkout.session.completed',
      data: { object: { id: 'cs_test', metadata: {} } },
    });
    const signature = signStripePayload(payload, process.env.STRIPE_WEBHOOK_SECRET);

    const ok = await api()
      .post('/api/v1/billing/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', signature)
      .send(payload);
    expect(ok.status).toBe(200);
    expect(ok.body.data.received).toBe(true);

    const bad = await api()
      .post('/api/v1/billing/webhooks/stripe')
      .set('Content-Type', 'application/json')
      .set('Stripe-Signature', 't=1,v1=deadbeef')
      .send(payload);
    expect(bad.status).toBe(400);
  });
});
