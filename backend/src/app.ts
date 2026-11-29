import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { env } from './config/env';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { requestLoggerMiddleware } from './common/middleware/request-logger.middleware';
import { rateLimitMiddleware } from './infrastructure/security/rate-limit';
import { notFoundHandler } from './common/middleware/not-found.middleware';
import { errorHandler } from './common/middleware/error-handler.middleware';
import { registerRoutes } from './routes';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // ── Security & transport ──────────────────────────────────────────
  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        const allowed = env.CORS_ORIGINS;
        if (allowed.includes('*') || allowed.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`CORS blocked for origin: ${origin}`));
      },
      credentials: true,
    })
  );
  app.use(rateLimitMiddleware);
  app.use(compression());

  // Stripe signs the raw body. JSON parsing that path would break verification.
  app.use((req, res, next) => {
    const pathOnly = req.originalUrl.split('?')[0];
    if (pathOnly === '/api/v1/billing/webhooks/stripe') {
      return express.raw({ type: 'application/json', limit: '1mb' })(req, res, next);
    }
    return express.json({ limit: '6mb' })(req, res, next);
  });
  app.use(express.urlencoded({ extended: false, limit: '100kb' }));

  // ── Observability ─────────────────────────────────────────────────
  app.use(requestIdMiddleware);
  app.use(requestLoggerMiddleware);

  // ── API ───────────────────────────────────────────────────────────
  registerRoutes(app);

  // ── Error boundary (must be last) ─────────────────────────────────
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
