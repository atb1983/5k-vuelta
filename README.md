# 5K Verde

Aplicación independiente de evento comunitario 5K, con proyecto propio (servidor, MongoDB, Render y Android). Spec en `5k-verde-spec.md`.

Recorrido actual: **Ciudad Real - Playa Park** (una vuelta, ~5,02 km por caminos de tierra), cargado en `data/course-config.json` como GeoJSON a partir del GPX `propuesta 1.gpx`. Evento cada sábado a las 9:00, cronometrado, con aviso de coches y perros permitidos.

## Estructura

- `server/` — rutas Express, schemas Zod, servicios (auth, sync, wallet, email, logs redactados), repositorios (`users.repo`, `events.repo`), modelos Mongoose, middleware.
- `web/js/simulate-event.js` — genera 8 corredores ficticios (`SIM01`–`SIM08`) para la simulación de evento completada del admin.
- `web/` — páginas HTML/CSS/JS de la app (landing, resultados, recorrido, perfil, campo/admin). Se sirven desde `server/standalone.mjs`, sin pipeline Vite.
- `data/` — datos estáticos (`course-config.json`, `ageGradeStandards.json`).

## Slugs técnicos

- Web: `/5k-verde`
- API: `/api/5k-verde`
- Base de datos MongoDB: `5k-verde` (propia; configurable con `FIVEK_VERDE_MONGO_DB`)
- Colecciones: `fivek_verde_users`, `fivek_verde_events`, `fivek_verde_audit_logs`, `fivek_verde_rate_limits` (opcional)
- Env: `FIVEK_VERDE_*` (ver spec §11)
- QR: `5KVERDE:<runnerId>` (SVG/PNG en `/me`; pase Apple Wallet `.pkpass` y enlace Google Wallet si hay credenciales configuradas)
- Cookie de sesión: `5kverde_session`

## Modo independiente (proyecto propio)

Esta carpeta está preparada para ser un proyecto y repositorio propios (Render + MongoDB propios):

- `package.json` propio con dependencias (`express`, `mongoose`, `zod`, `bcrypt`, `dotenv`) y scripts `start`, `test`, `smoke`.
- `render.yaml` para un servicio web de Render. En el repo nuevo, copia el contenido de esta carpeta a la raíz (o usa `rootDir: 5k-verde` si sigue en el monorepo).
- `.env.example` y `.gitignore` propios.
- `server/standalone.mjs` sirve la app sin Trip Dialed. Correo opcional por Resend (`RESEND_API_KEY`, `EMAIL_FROM`).
- `scripts/smoke.mjs` es el smoke test local (`npm run smoke`).
- Logs, assets (Leaflet, logo, Wallet) y `/api/auth/csrf` son locales.
- `.vscode/tasks.json` incluye tareas propias: instalar, reiniciar servidor, tests, smoke y construir APK Android.
- Android usa Capacitor (`capacitor.config.json`, `scripts/build-apk.sh`). Antes de construir, ejecuta `npm install` y `npm run android:add`; necesita JDK 17-23 y Android SDK. El APK de depuración queda en `android/app/build/outputs/apk/debug/app-debug.apk`.
- La app Android empaqueta `web/`. Si necesita hablar con el servidor desplegado, configura la URL remota al añadir Capacitor o en `web/js/main.js`; las rutas `/api/5k-verde` son relativas.

```bash
cd 5k-verde
npm install
cp .env.example .env
npm start
```

En local y desarrollo, `APP_BASE_URL` es obligatorio en producción para el Control de origen (CSRF). En un dominio propio, `https://tu-dominio.com` debe apuntar a `APP_BASE_URL`; las rutas web siguen en `/5k-verde/` y `/api/5k-verde/`.

## Todo list for you (cutover)

- [ ] Create the new git repository and copy this folder (`5k-verde/`) to its root. Keep `.env` out of git.
- [ ] Run `npm install` in the new repository and commit `package-lock.json`.
- [ ] Create a new Render Web Service from `render.yaml` (or set the same env vars manually).
- [ ] Create a MongoDB Atlas project, database `5k-verde`, and a database user. Set `MONGO_URI` and `FIVEK_VERDE_MONGO_DB=5k-verde` in Render.
- [ ] Run the data migration in dry-run mode first, then for real:
  `node scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner --dry-run`
  `node scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner`
- [ ] Set all Render env vars from `.env.example`: `APP_BASE_URL`, `FIVEK_VERDE_JWT_SECRET`, `FIVEK_VERDE_FIELD_TOKEN_SECRET`, admin/volunteer PINs, `FIVEK_VERDE_VOLUNTEER_EMAIL`, `FIVEK_VERDE_RATE_LIMIT_STORE=mongo`.
- [ ] Add production Cloudflare Turnstile keys: `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- [ ] Add Resend email settings (`RESEND_API_KEY`, `EMAIL_FROM`) and test a password reset and a volunteer email.
- [ ] Optional: configure Apple Wallet and Google Wallet credentials, then test a pass.
- [ ] Deploy and open `/healthz`. The response must be `{"ok":true,"app":"5k-la-vuelta-verde"}`.
- [ ] Run `npm run smoke` against the live URL: `FIVEK_VERDE_BASE_URL=https://<your-site> npm run smoke`.
- [ ] Test in a browser: register, login, field PIN login, sync results, admin approve, public results, event status, footer sponsor logo, and admin pending list (no 429).
- [ ] Check the audit backup, retention prune, and rate limits on the new Render service.
- [ ] Android: run `npm run android:add`, set the deployed server URL if the app needs the API, then run `npm run apk`. Test the APK on a device.
- [ ] Decide the final URL. Current paths are `/5k-verde/` and `/api/5k-verde/`; `/` redirects to `/5k-verde/`. Moving to root paths needs a link rewrite.
- [ ] After the new site works, remove the old `5k-verde/` folder from the Trip Dialer repository and update any links there.

## Pruebas

```bash
npm test
FIVEK_VERDE_TEST_MONGO_URI="$MONGO_URI" node --test server/integration.mongo.tests.mjs
```

Migración de datos existentes a la base propia `5k-verde`:

```bash
node scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner --dry-run
node scripts/migrate-to-own-db.mjs --mongo "$MONGO_URI" --source-db trip-planner
```

Runbook de despliegue y operación: `docs/runbook.md`.
