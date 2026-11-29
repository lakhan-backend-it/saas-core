# API overview

Base URL: `/api/v1`  
Interactive: `/api/docs` · OpenAPI JSON: `/api/docs.json`

Auth header: `Authorization: Bearer <accessToken>`  
Optional: `X-Tenant-ID` (must equal JWT tenant for non–Super Admin)

## Modules

| Prefix | Auth | Notes |
|--------|------|--------|
| `/health/live` | — | Liveness |
| `/health/ready` | — | DB readiness |
| `/auth/*` | mixed | register, login, refresh, logout, me, switch-tenant |
| `/plans` | Super Admin | CRUD; `/plans/catalog` any authenticated |
| `/features` | Super Admin | Feature catalog |
| `/subscriptions` | Super Admin | List / assign plan to tenant |
| `/tenants` | Super Admin | List / create / update |
| `/users` | Tenant Admin+ | Tenant members |
| `/invitations` | Tenant Admin+ | Create/list; `/accept` public |
| `/projects` | Member + feature `projects` | CRUD, soft delete, quota |
| `/tasks` | Member + feature `tasks` | CRUD, soft delete |
| `/usage` | Tenant | Features, limits, usage records |
| `/files` | Member + feature `file_uploads` | Upload metadata; `GET /files/:id/download` returns bytes |
| `/billing/invoices` | Tenant | Paginated list |
| `/billing/checkout` | Tenant Admin | Plan change at `Plan.priceCents` (client amount rejected) |
| `/billing/webhooks/stripe` | Stripe signature | Raw body; marks the matching invoice paid |
| `/billing/admin/invoices` | Super Admin | Paginated cross-tenant invoices |
| `/audit-logs` | Tenant Admin / Super Admin | Recent actions |
| `/notifications` | Authenticated | In-app list / mark read |

## Response envelope

Success:

```json
{ "success": true, "data": {}, "meta": { "total": 0, "page": 1, "limit": 20, "totalPages": 0, "hasNext": false, "nextPage": null }, "requestId": "…" }
```

List routes accept `page` and `limit` (default 1 and 20, max 100).

Error:

```json
{ "success": false, "code": "FEATURE_DISABLED", "message": "…", "requestId": "…" }
```

Stable codes live in `backend/src/common/errors/error-codes.ts`.

## Demo credentials

See root `README.md` (seed users after `npm run prisma:seed`).
