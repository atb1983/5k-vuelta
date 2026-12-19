import express from 'express';
import { createAuthRoutes } from './routes/auth.routes.mjs';
import { createPublicRoutes } from './routes/public.routes.mjs';
import { createFieldRoutes } from './routes/field.routes.mjs';
import { createPageRoutes } from './routes/pages.routes.mjs';
import { invalidatePublicApiCache } from './services/cache.service.mjs';

export function createFiveKVerdeApiRouter(deps = {}) {
  const router = express.Router();
  // Public GET responses are cached in memory; clear them after any successful write
  // so admin/field changes show up right away.
  router.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.on('finish', () => {
        if (res.statusCode < 400) invalidatePublicApiCache();
      });
    }
    next();
  });
  router.use(createAuthRoutes(deps));
  router.use(createPublicRoutes(deps));
  router.use(createFieldRoutes(deps));
  return router;
}

export function createFiveKVerdePagesRouter(deps = {}) {
  return createPageRoutes(deps);
}
