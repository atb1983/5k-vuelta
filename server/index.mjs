import express from 'express';
import { createAuthRoutes } from './routes/auth.routes.mjs';
import { createPublicRoutes } from './routes/public.routes.mjs';
import { createFieldRoutes } from './routes/field.routes.mjs';
import { createPageRoutes } from './routes/pages.routes.mjs';

export function createFiveKVerdeApiRouter(deps = {}) {
  const router = express.Router();
  router.use(createAuthRoutes(deps));
  router.use(createPublicRoutes(deps));
  router.use(createFieldRoutes(deps));
  return router;
}

export function createFiveKVerdePagesRouter(deps = {}) {
  return createPageRoutes(deps);
}
