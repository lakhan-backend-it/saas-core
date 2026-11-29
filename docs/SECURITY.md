# Security notes

## Implemented

- Passwords hashed with bcrypt (`BCRYPT_ROUNDS`)
- Short-lived access JWT + opaque refresh tokens (**SHA-256 hash only** in DB)
- Refresh **rotation** (reuse of old refresh → 401)
- Auth route rate limit (skipped only when `NODE_ENV=test`)
- Helmet, CORS allowlist, bounded JSON body
- Generic login errors (no email enumeration)
- Tenant spoof block: `X-Tenant-ID` must match JWT tenant
- RBAC via `requireRoles` on admin/tenant-admin routes
- Feature gating via `requireFeature`
- Soft delete filters on tenant resources
- Central error handler (no stack traces in production)
- Integration tests: isolation, RBAC, feature gates, refresh rotation
- Every authenticated request re-checks user, membership, and tenant `isActive`
- CORS allowlist is exact origins only (no `*.vercel.app` wildcard)
- File bytes are stored in Postgres and downloaded only with a tenant-scoped token
- Checkout price is `Plan.priceCents`. A client `amountCents` is rejected
- `POST /api/v1/billing/webhooks/stripe` verifies `Stripe-Signature` before marking an invoice paid
- Invite mail goes through the SMTP adapter when `SMTP_HOST` is set

## Threat model (practical)

| Threat | Mitigation |
|--------|------------|
| Cross-tenant IDOR | JWT tenant + query `tenantId` filter; tests assert denial |
| Header spoof | Mismatch → 403 |
| Brute-force login | Auth rate limit |
| Stolen refresh | Rotation; hash-at-rest |
| Plan bypass | Middleware feature gate + usage assert on create |

## Known gaps (not production-hardened)

Documented for honesty — expected follow-ups for a real SaaS:

1. HttpOnly Secure cookies instead of `localStorage` for refresh
2. Redis-backed rate limits for multi-instance
3. MFA / password reset / email verification
4. When `STRIPE_SECRET_KEY` is unset, checkout still marks the invoice paid (simulated) using the server-side plan price. Live keys wait for the signed webhook.

## Secrets

Never commit `.env`. Production JWT secrets are generated on Render; Neon `DATABASE_URL` is injected as an env var.
