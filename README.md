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
- [ ] Set all Render env vars from `.env.example`: `APP_BASE_URL`, `FIVEK_VERDE_JWT_SECRET`, `FIVEK_VERDE_VOLUNTEER_EMAIL`, `FIVEK_VERDE_RATE_LIMIT_STORE=mongo`.
- [ ] Add production Cloudflare Turnstile keys: `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
- [ ] Add Resend email settings (`RESEND_API_KEY`, `EMAIL_FROM`) and test a password reset and a volunteer email.
- [ ] Optional: configure Apple Wallet and Google Wallet credentials, then test a pass.
- [ ] Deploy and open `/healthz`. The response must be `{"ok":true,"app":"5k-la-vuelta-verde"}`.
- [ ] Run `npm run smoke` against the live URL: `FIVEK_VERDE_BASE_URL=https://<your-site> npm run smoke`.
- [ ] Test in a browser: register, login, staff session access (volunteer/director/admin), sync results, review/approve, public results, event status, footer sponsor logo, and admin pending list (no 429).
- [ ] Check the audit backup, retention prune, and rate limits on the new Render service.
- [ ] Android: run `npm run android:add`, set the deployed server URL if the app needs the API, then run `npm run apk`. Test the APK on a device.
- [ ] Decide the final URL. Current paths are `/5k-verde/` and `/api/5k-verde/`; `/` redirects to `/5k-verde/`. Moving to root paths needs a link rewrite.
- [ ] After the new site works, remove the old `5k-verde/` folder from the Trip Dialer repository and update any links there.

## Copias de seguridad (backup)

Atlas M0 (gratis) no incluye backups ni snapshots. El proyecto tiene su propio sistema:

- Backup completo (todas las colecciones, incluye hashes de contraseña para poder restaurar cuentas):
  ```bash
  npm run backup                                   # usa .env y escribe en backups/5k-verde-backup-*.json.gz
  node scripts/backup-mongo.mjs --db 5k-verde --out backups
  ```
  Los archivos contienen datos personales: no los subas a git. Se crean con permisos `600`.
- Restaurar (borra y vuelve a insertar cada colección del archivo; conserva los índices):
  ```bash
  node scripts/restore-mongo.mjs --file backups/5k-verde-backup-XXXX.json.gz --dry-run
  node scripts/restore-mongo.mjs --file backups/5k-verde-backup-XXXX.json.gz --yes
  ```
  Prueba siempre primero la restauración en una base de datos de pruebas (`--db 5k-verde-test`).
- Backup automático diario: `.github/workflows/mongo-backup.yml` (03:15 UTC). Añade estos secretos en GitHub → Settings → Secrets and variables → Actions:
  - `MONGO_URI`: cadena de conexión de Atlas (puede ser un usuario de solo lectura).
  - `BACKUP_ENCRYPTION_KEY`: contraseña larga y aleatoria para cifrar el archivo.
  El workflow comprueba que el `.gz` es válido, falla si la base de datos está vacía (para detectar un `--db` equivocado), cifra con AES-256 y sube el archivo y su `sha256` como artifact del run. Se conserva 90 días; con ejecución diaria siempre tienes los últimos 90 días. También se puede lanzar a mano desde la pestaña Actions. Si quieres copias más antiguas, configura además un destino externo (por ejemplo Cloudflare R2 o S3) o descarga el artifact el primer día de cada mes.
- Descargar y descifrar un backup de GitHub Actions:
  ```bash
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -in 5k-verde-backup-XXXX.json.gz.enc -out 5k-verde-backup-XXXX.json.gz -pass env:BACKUP_ENCRYPTION_KEY
  ```
- El botón Admin → Descargar backup (`/api/5k-verde/admin/backup`) sigue disponible para exportar datos sin hashes de contraseña; no sirve para una recuperación completa.

## Instalar la app y publicar el APK

La web se puede instalar como PWA desde la portada (botón «Instalar app» en Chrome/Android; en iPhone, Safari → Compartir → «Añadir a pantalla de inicio»). El manifest está en `web/manifest.webmanifest` y los iconos en `web/img/icon-192.png` y `web/img/icon-512.png`. El botón «Descargar APK Android» de la portada enlaza a `https://github.com/atb1983/5k-vuelta/releases/latest`. La portada también muestra un QR que apunta a la ruta corta `/app`, que redirige (302) a esa URL de GitHub; se puede cambiar con la variable `FIVEK_VERDE_APK_URL`.

### APK firmado (release)

1. Crear el keystore una sola vez y guardarlo fuera del repo (y una copia de seguridad):
   ```bash
   /opt/homebrew/opt/openjdk@21/bin/keytool -genkeypair -v -storetype PKCS12 \
     -keystore ~/keystores/la-vuelta-verde-upload.p12 -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Crear `android/keystore.properties` (está en `.gitignore`; no se sube a git):
   ```properties
   storeFile=/Users/alex/keystores/la-vuelta-verde-upload.p12
   storePassword=TU_CONTRASEÑA
   keyAlias=upload
   keyPassword=TU_CONTRASEÑA_DE_CLAVE
   ```
3. Antes de construir, comprobar que `capacitor.config.json` tiene `server.url` con el servidor desplegado (`https://la-vuelta-verde.onrender.com/5k-verde/`). El APK lleva dentro una copia de `web/` (`LocalShellWebViewClient`): sirve las páginas y los assets locales para que la interfaz se vea siempre, aunque Render esté lento o dormido, y usa la red solo para `/api/...` y sitios externos. La API y las cookies siguen funcionando porque el origen de la página es la URL de Render.
4. Construir:
   ```bash
   bash scripts/build-apk.sh assembleRelease
   ```
   El APK queda en `android/app/build/outputs/apk/release/app-release.apk`.
5. Publicar en GitHub Releases (requiere `gh auth login` o `GH_TOKEN`):
   ```bash
   npm run apk:test   # APK de prueba (debug) -> pre-release test-YYYYMMDD-HHMMSS
   npm run apk:prod   # APK firmado de producción -> release v<versionName> marcado como latest
   ```
   - `apk:test` sube `5k-verde-test.apk` como pre-release. No cambia el release `latest`. El id de la app es `es.lavueltaverde.app.test`, así que se instala al lado de la app de producción.
   - `apk:prod` exige `android/keystore.properties`, sube `5k-verde-android.apk` y marca el release como `latest`. El botón «Descargar APK Android» y el QR de la portada (`/releases/latest` y `/app`) siempre llevan a ese APK.
   - También están como tareas de VS Code: «5K: Publish TEST APK to GitHub» y «5K: Publish PROD APK to GitHub».
   - Sin `gh` local: el workflow de GitHub Actions `.github/workflows/android-test-apk.yml` construye y sube el APK de prueba como pre-release cuando se empuja un tag `test-*` (por ejemplo `git tag test-20261219-01 && git push origin test-20261219-01`) o al lanzarlo a mano desde la pestaña Actions. Usa el `GITHUB_TOKEN` automático, no necesita claves locales.
6. En cada versión, subir `versionCode` (1, 2, 3…) y `versionName` en `android/app/build.gradle`. Firmar siempre con el mismo keystore y alias; si cambia la clave, Android rechaza la actualización sobre la app instalada.

## Rendimiento, caché y accesibilidad

- Node fijado a `22.12.0` (`.node-version`, `render.yaml`, `engines` de `package.json`).
- El servidor abre el puerto antes de conectar a Mongo y reintenta la conexión en segundo plano (con aviso sobre la lista de IP de Atlas si falla el TLS).
- Respuestas públicas GET con caché en memoria (`server/services/cache.service.mjs`) y cabeceras `Cache-Control`; se limpia al hacer cualquier escritura correcta. Respuestas de cuenta/campo/admin usan `Cache-Control: no-store`.
- Compresión gzip/brotli/deflate sin dependencias (`server/middleware/compress.mjs`).
- Service worker (`web/sw.js`): assets cache-first, API pública stale-while-revalidate, HTML network-first.
- Las tablas y búsquedas (resultados, auditoría, actividades, publicados) aplican `debounce` al escribir en el filtro para no re-renderizar en cada tecla.
- Pestañas y diálogos con soporte de teclado y foco; ver `npm test` y las comprobaciones de `server/middleware/compress.tests.mjs`.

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
