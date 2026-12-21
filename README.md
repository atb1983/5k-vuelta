# 5K La Vuelta Verde

Aplicación web y móvil para una comunidad de 5 km: quedadas semanales, resultados, voluntariado y perfiles de participantes.

## Características

- Calendario de quedadas con inscripción para correr o ayudar como voluntario.
- Cronometraje y registro de llegadas en campo (QR y manual).
- Publicación y revisión de resultados con informe y envío de emails.
- Perfiles personales con historial, mejores marcas y hitos.
- Panel de administración: estado de quedadas, noticias, voluntariado fijo, auditoría y copias de seguridad.
- App Android (Capacitor) que empaqueta la web para uso sin conexión parcial.

## Stack

- **Servidor:** Node.js (ESM) + Express
- **Base de datos:** MongoDB (Mongoose)
- **Validación:** Zod
- **Frontend:** HTML/CSS/JS estático servido por Express (sin bundler)
- **Móvil:** Capacitor (Android)
- **Despliegue:** Render (configuración en `render.yaml`)

## Requisitos

- Node.js 22.x (ver `.node-version`)
- MongoDB (local o Atlas)
- JDK 17–23 y Android SDK (solo para compilar el APK)

## Instalación

```bash
npm install
cp .env.example .env
# Edita .env con tus valores (MongoDB, secreto JWT, URL base, etc.)
npm start
```

La aplicación queda disponible en `http://localhost:3010`.

## Variables de entorno

Copia `.env.example` a `.env` y completa los valores. Las variables principales:

- `APP_BASE_URL` — URL pública de la app (obligatoria en producción para CSRF).
- `FIVEK_VERDE_MONGODB_URI` / `MONGO_URI` — conexión a MongoDB.
- `FIVEK_VERDE_MONGO_DB` — nombre de la base de datos (por defecto `5k-verde`).
- `FIVEK_VERDE_JWT_SECRET` — secreto para sesiones.
- `FIVEK_VERDE_VOLUNTEER_EMAIL` — email de contacto de voluntariado.
- `FIVEK_VERDE_RATE_LIMIT_STORE` — `mongo` en producción.

No subas `.env` al repositorio. Las claves opcionales (Turnstile, Resend, Wallet) se documentan en `.env.example`.

## Scripts

```bash
npm start          # servidor con recarga (desarrollo)
npm run start:prod # servidor en modo producción
npm test           # pruebas unitarias
npm run smoke      # smoke test (requiere servidor corriendo)
npm run apk        # compilar APK de depuración
```

## Estructura del proyecto

```
server/   Rutas Express, schemas, servicios, repositorios, modelos
web/      Páginas HTML/CSS/JS y service worker
data/     Configuración de recorrido y datos estáticos
scripts/  Migración, backup y utilidades
docs/     Runbook de despliegue y operación
```

## Despliegue

El despliegue se realiza con Render (`render.yaml`) y MongoDB Atlas. Sigue el runbook completo en `docs/runbook.md` para configurar el servicio, las variables de entorno, las copias de seguridad y las comprobaciones de salud.

## App Android

El APK se construye con Capacitor. Requiere JDK 17–23 y Android SDK:

```bash
npm run android:add   # primera vez
npm run apk           # compila el APK de depuración
```

El APK firmado y la publicación en GitHub Releases se documentan en `docs/runbook.md`.

El inicio de sesión con Google en Android usa Credential Manager nativo (`GoogleSignInPlugin`) y el mismo endpoint `/api/5k-verde/auth/google`. Requiere un cliente OAuth de tipo Android en el mismo proyecto de Google Cloud que el cliente web: nombre de paquete `es.lavueltaverde.app` y SHA-1 de la clave de firma release. Para crearlo: Google Cloud Console → Google Auth Platform (o APIs & Services → Credentials) → Create client → Android; pega el nombre del paquete y el SHA-1 de la huella de la clave release. Si publicas en Google Play, añade también el SHA-1 de Play App Signing. Sin ese cliente, Google rechaza la petición con un error de desarrollador. En navegadores se sigue usando Google Identity Services; en WebView no se usa el flujo web de Google.

Play Protect puede avisar al instalar el APK fuera de Play Store («App bloqueada para proteger tu dispositivo»). Es normal si la app no se publica en Play Store. En la página `/instalar` se indican los pasos: «Más detalles» → «Instalar de todos modos». Para quitar el aviso de forma definitiva, publica la app en Google Play (prueba interna/cerrada) con la misma firma y `applicationId`.

Versiones de la app: usa incrementos de parche a partir de 1.3.1 (`1.3.1`, `1.3.2`, `1.3.3`…). En cada release sube `versionCode` en 1 y actualiza a la misma versión `versionName` (`android/app/build.gradle`), `WEB_VERSION` (`web/js/main.js`), `MIN_CLIENT_VERSION` (`server/app-version.mjs`), `FIVEK_VERDE_MIN_CLIENT_VERSION` (`render.yaml` y `.env.example`). El script de release comprueba que coinciden. El servidor usa `MIN_CLIENT_VERSION` si la variable de Render falta, está vacía o es anterior a la versión actual, así que la app antigua queda bloqueada aunque Render no tenga la variable.

## Pruebas

```bash
npm test
# Integración (requiere MongoDB):
FIVEK_VERDE_TEST_MONGO_URI="$MONGO_URI" node --test server/integration.mongo.tests.mjs
```

## Seguridad

- No subas `.env` ni claves al repositorio.
- Trata los flujos de autenticación, CSRF, PIN, tokens y email como sensibles.
- El control de origen depende de que `APP_BASE_URL` coincida con el origen real.

## Licencia

Consulta el archivo `LICENSE` del repositorio.