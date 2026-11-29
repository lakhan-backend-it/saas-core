import type { Express } from 'express';
import swaggerUi from 'swagger-ui-express';

const bearer = [{ bearerAuth: [] }];

function jsonBody(example: Record<string, unknown>, required: string[] = []) {
  return {
    required: true,
    content: {
      'application/json': {
        schema: {
          type: 'object',
          required,
          example,
        },
      },
    },
  };
}

const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Multi-Tenant SaaS Core API',
    version: '1.0.0',
    description:
      'Softlligence practical task API — tenant isolation, plans/feature gating, JWT RBAC, usage limits.',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      tenantHeader: { type: 'apiKey', in: 'header', name: 'X-Tenant-ID' },
    },
    schemas: {
      ErrorResponse: {
        type: 'object',
        properties: {
          success: { type: 'boolean', example: false },
          code: { type: 'string' },
          message: { type: 'string' },
          requestId: { type: 'string' },
        },
      },
    },
  },
  paths: {
    '/health/live': {
      get: {
        tags: ['Health'],
        summary: 'Liveness probe',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness probe (DB)',
        responses: { '200': { description: 'Ready' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register user + tenant workspace',
        requestBody: jsonBody(
          {
            email: 'owner@example.com',
            password: 'Password1',
            fullName: 'Workspace Owner',
            tenantName: 'Acme Studio',
          },
          ['email', 'password', 'fullName', 'tenantName']
        ),
        responses: { '201': { description: 'Created' }, '409': { description: 'Conflict' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login',
        requestBody: jsonBody(
          { email: 'admin@acme-free.local', password: 'TenantAdmin1!' },
          ['email', 'password']
        ),
        responses: { '200': { description: 'Tokens issued' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token',
        requestBody: jsonBody({ refreshToken: 'paste-refresh-token' }, ['refreshToken']),
        responses: { '200': { description: 'New token pair' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token',
        requestBody: jsonBody({ refreshToken: 'paste-refresh-token' }, ['refreshToken']),
        responses: { '200': { description: 'Revoked' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        security: bearer,
        summary: 'Current user + memberships',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/auth/switch-tenant': {
      post: {
        tags: ['Auth'],
        security: bearer,
        summary: 'Switch active workspace',
        requestBody: jsonBody({ tenantId: 'tenant_cuid' }, ['tenantId']),
        responses: { '200': { description: 'New token pair' } },
      },
    },
    '/plans': {
      get: {
        tags: ['Plans'],
        security: bearer,
        summary: 'List plans (Super Admin)',
        responses: { '200': { description: 'OK' }, '403': { description: 'Forbidden' } },
      },
      post: {
        tags: ['Plans'],
        security: bearer,
        summary: 'Create plan',
        requestBody: jsonBody(
          { name: 'Business', code: 'business', description: 'Business plan', priceCents: 5000 },
          ['name', 'code']
        ),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/plans/catalog': {
      get: {
        tags: ['Plans'],
        security: bearer,
        summary: 'Active plan catalog (any authenticated user)',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/features': {
      get: {
        tags: ['Features'],
        security: bearer,
        summary: 'List feature catalog',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/subscriptions': {
      get: {
        tags: ['Subscriptions'],
        security: bearer,
        summary: 'List subscriptions',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/subscriptions/assign': {
      post: {
        tags: ['Subscriptions'],
        security: bearer,
        summary: 'Assign plan to tenant',
        requestBody: jsonBody(
          { tenantId: 'tenant_cuid', planId: 'plan_cuid', status: 'ACTIVE' },
          ['tenantId', 'planId']
        ),
        responses: { '200': { description: 'Assigned' } },
      },
    },
    '/tenants': {
      get: {
        tags: ['Tenants'],
        security: bearer,
        summary: 'List tenants',
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Tenants'],
        security: bearer,
        summary: 'Create tenant',
        requestBody: jsonBody({ name: 'Northwind', slug: 'northwind' }, ['name']),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        security: bearer,
        summary: 'List users in active tenant',
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Users'],
        security: bearer,
        summary: 'Create a user in the active tenant',
        requestBody: jsonBody(
          {
            email: 'member@example.com',
            fullName: 'Tenant Member',
            password: 'Password1',
            role: 'TENANT_USER',
          },
          ['email', 'fullName', 'password']
        ),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/projects': {
      get: {
        tags: ['Projects'],
        security: bearer,
        summary: 'List projects (feature: projects)',
        responses: { '200': { description: 'OK' }, '403': { description: 'Feature disabled / limit' } },
      },
      post: {
        tags: ['Projects'],
        security: bearer,
        summary: 'Create project',
        requestBody: jsonBody(
          { name: 'Website refresh', description: 'Marketing site' },
          ['name']
        ),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/tasks': {
      get: {
        tags: ['Tasks'],
        security: bearer,
        summary: 'List tasks (feature: tasks)',
        responses: { '200': { description: 'OK' }, '403': { description: 'Feature disabled' } },
      },
      post: {
        tags: ['Tasks'],
        security: bearer,
        summary: 'Create task',
        requestBody: jsonBody(
          { projectId: 'project_cuid', title: 'Draft homepage', description: 'First version' },
          ['projectId', 'title']
        ),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/usage': {
      get: {
        tags: ['Usage'],
        security: bearer,
        summary: 'Tenant usage + plan limits',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/invitations': {
      get: {
        tags: ['Invitations'],
        security: bearer,
        summary: 'List invitations',
        responses: { '200': { description: 'OK' } },
      },
      post: {
        tags: ['Invitations'],
        security: bearer,
        summary: 'Create invitation',
        requestBody: jsonBody(
          { email: 'invitee@example.com', role: 'TENANT_USER' },
          ['email']
        ),
        responses: { '201': { description: 'Created' } },
      },
    },
    '/invitations/accept': {
      post: {
        tags: ['Invitations'],
        summary: 'Accept invitation',
        requestBody: jsonBody(
          {
            token: 'paste-token-from-accept-url',
            fullName: 'Invited User',
            password: 'Password1',
          },
          ['token', 'fullName', 'password']
        ),
        responses: { '200': { description: 'Accepted' } },
      },
    },
    '/audit-logs': {
      get: {
        tags: ['Audit'],
        security: bearer,
        summary: 'Recent audit logs',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/notifications': {
      get: {
        tags: ['Notifications'],
        security: bearer,
        summary: 'List notifications',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/files': {
      get: {
        tags: ['Files'],
        security: bearer,
        summary: 'List files (feature: file_uploads)',
        responses: { '200': { description: 'OK' }, '403': { description: 'Feature disabled' } },
      },
      post: {
        tags: ['Files'],
        security: bearer,
        summary: 'Upload a file as base64 (max 5MB, Pro plan)',
        requestBody: jsonBody(
          {
            fileName: 'notes.txt',
            mimeType: 'text/plain',
            contentBase64: 'SGVsbG8=',
          },
          ['fileName', 'mimeType', 'contentBase64']
        ),
        responses: { '201': { description: 'Created' }, '403': { description: 'Feature disabled' } },
      },
    },
    '/billing/invoices': {
      get: {
        tags: ['Billing'],
        security: bearer,
        summary: 'Tenant invoices',
        responses: { '200': { description: 'OK' } },
      },
    },
    '/billing/checkout': {
      post: {
        tags: ['Billing'],
        security: bearer,
        summary: 'Checkout using Plan.priceCents (simulated without STRIPE_SECRET_KEY)',
        requestBody: jsonBody({ planId: 'plan_cuid' }, ['planId']),
        responses: { '201': { description: 'Created' }, '400': { description: 'Client price rejected' } },
      },
    },
    '/billing/webhooks/stripe': {
      post: {
        tags: ['Billing'],
        summary: 'Stripe webhook (raw body, Stripe-Signature). Marks the invoice paid.',
        responses: {
          '200': { description: 'Accepted' },
          '400': { description: 'Invalid signature' },
          '503': { description: 'Webhook secret not configured' },
        },
      },
    },
    '/files/{id}/download': {
      get: {
        tags: ['Files'],
        security: bearer,
        summary: 'Download a file the caller owns in this tenant',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'File bytes' }, '401': { description: 'Auth required' } },
      },
    },
  },
};

export function setupSwagger(app: Express) {
  app.get('/api/docs.json', (_req, res) => res.json(openApiDocument));
  app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
}
