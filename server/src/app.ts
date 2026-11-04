import { randomUUID } from 'node:crypto';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env } from './config/env';
import { logger } from './config/logger';
import { errorHandler, notFoundHandler } from './common/middleware/error-handler';
import { apiLimiter } from './common/middleware/rate-limit';
import { fail, ok } from './common/response';
import { isDbReady } from './db/connection';
import { apiRouter } from './routes';

/** Builds the Express app without opening any connection, so tests can drive it directly. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY > 0) {
    app.set('trust proxy', env.TRUST_PROXY);
  }

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const id = req.headers['x-request-id']?.toString() ?? randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      // One short line per request: method, url, status, time. Full headers are noise (and cookies).
      serializers: {
        req: (req) => ({ id: req.id, method: req.method, url: req.url }),
        res: (res) => ({ statusCode: res.statusCode }),
      },
      // Health probes would drown out real traffic in the logs.
      autoLogging: { ignore: (req) => req.url === '/health' || req.url === '/ready' },
    }),
  );
  app.use(helmet());
  app.use(cors({ origin: env.CLIENT_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Liveness: the process is up. Readiness: it can actually serve requests.
  app.get('/health', (_req, res) => {
    ok(res, { status: 'ok' }, 'API is running');
  });
  app.get('/ready', (_req, res) => {
    const ready = isDbReady();
    if (ready) {
      ok(res, { status: 'ready' }, 'API is ready');
    } else {
      fail(res, 503, 'SERVICE_UNAVAILABLE', 'The database is not connected yet');
    }
  });

  app.use('/api/v1', apiLimiter, apiRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
