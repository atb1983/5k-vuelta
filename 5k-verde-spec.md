# Especificación técnica y funcional: 5K Verde (aplicación independiente)

## 0. Estado de la auditoría (2026-12-19)

Este documento se ha contrastado con el código real de `5k-verde/`. Resumen:

**Corregido en código y spec**
- La protección CSRF/origen es propia: `server/middleware/csrf-origin.mjs` valida `Origin` y un token firmado con caducidad. El cliente obtiene el token en `GET /api/auth/csrf` y lo envía como `X-CSRF-Token`.
- El esquema de sync ahora acepta y valida `timezone`, `locationName`, `distanceKm` y fechas reales (rechaza `2026-02-31`, horas `25:00`, etc.). Existe un esquema separado para la corrección admin (`adminEventUpdateSchema`), que no exige `draftId`.
- La corrección admin usa el mismo constructor de finishers que la sync, marca `status: 'corrected'` y audita `event.correct`.
- La sync y la corrección admin recalculan de forma determinista (`recalcAllStats`) en lugar de depender de agregados forward-only.
- La idempotencia de sync guarda `draftFingerprint`; el mismo `draftId` con contenido distinto devuelve `DRAFT_CONFLICT` (409).
- `sessionVersion` en `fivek_verde_users` invalida cookies existentes al cambiar o restablecer contraseña; `PUT /me/password` reemite solo la cookie actual.
- El acceso de campo/dirección/admin usa solo la cookie de sesión `5kverde_session` y el rol del usuario; no hay PIN ni tokens de campo legacy.
- Límites de perfil alineados con Mongoose (`firstName/lastName` 60, `club` 80, `email` 254); se puede borrar el email (`''` → `null`); `marketingOptIn` se rechaza porque no existe en el modelo.
- Categorías de edad con formato tipo parkrun (`JM10`, `SM20-24`, `VM35-39`, `VW45-49`, `VW90+`), hitos `10/25/50/100/250/500` y tabla de age grade movida a `5k-verde/data/ageGradeStandards.json` (valores aproximados, pendiente tabla licenciada).
- La tabla de resultados del evento tiene búsqueda, orden en vivo y densidad detallada/compacta (`5k-verde/web/js/event-table.js`); la página de detalle incluye ayuda desplegable.
- UI/UX renovada: CSS responsive propio (`5k-verde/web/css/fivek-verde.css`), skip links, foco visible, botones/controles de 44 px, navegación móvil desplazable, footer oscuro accesible, tarjetas de estadísticas y formularios con autocompletado/estados accesibles.
- El recorrido real está cargado en `5k-verde/data/course-config.json`: **Ciudad Real - Playa Park**, una vuelta de ~5,02 km por caminos de tierra (GPX Garmin Connect de 171 puntos simplificado a 27 puntos GeoJSON), con salida/meta y centro del mapa. El contenido indica evento cada sábado a las 9:00, cronometrado, aviso de coches y perros permitidos. **Siguiente paso:** soportar varios recorridos (PR-5KV-15).

**Implementado en la continuación de PRs**
- QR local sin dependencias en `5k-verde/web/js/qr.js` (versión 3-M, modo byte, hasta 42 bytes): `/5k-verde/me` muestra el QR SVG, permite descargar PNG y ofrece pase Apple Wallet (`.pkpass`) o enlace Google Wallet cuando hay credenciales configuradas (`wallet.service.mjs` + tests).
- Renderer de recorrido admite GeoJSON, GPX y `encoded_polyline`; fallback a imagen estática o texto; botón de pantalla completa.
- Caché offline de corredores (`5kverde_runners_cache`) en modo campo, con `datalist` para entrada manual.
- PR-5KV-10: limpieza de buckets caducados en el rate limiter; runbook de despliegue/operación en `docs/runbooks/5k-verde.md`.
- Tests añadidos: QR, tracks de recorrido, rate limit, DTO público sin PII/secretos, `publicUser` sin campos sensibles.

**Implementado en la continuación de PRs**
- Repositorios reales `users.repo.mjs` y `events.repo.mjs`, usados por auth, rutas públicas, campo, sync y recálculo, con tests de contrato (modelos falsos).
- Rate limiter con almacén compartido opcional en Mongo (`FIVEK_VERDE_RATE_LIMIT_STORE=mongo`, colección `fivek_verde_rate_limits`, TTL en `resetAt`, fallback a memoria).
- Flujo de campo reorganizado: ficha **Datos del evento** (curso, edición, fecha, voluntarios, notas) que se colapsa al aceptar, pestañas **Cronómetro / Llegadas / Escáner QR**, tabla de llegadas editable (posición, tiempo `mm:ss`/segundos, runner, token), selector de evento/recorrido (`GET /courses`), diálogos compartidos de confirmación/error, sesión con cierre y service worker network-first para HTML/JS y cache-first para CSS.
- Simulación admin con perfiles `SIM01`–`SIM08` (nombre, género, edad, club, carreras previas, PB e hitos), corrección admin al sobrescribir una edición existente y enlace de filas de auditoría/historial a la página pública del evento.
- Recuperación de contraseña corregida (esquema de `forgot-password` y host local del enlace), validación de registro sin Turnstile configurado, y nombre del recorrido con enlace en el detalle de evento.
- Índices finales en modelos 5K (`email`, `simulated`, `date+editionNumber`, `createdAt`, `targetType+targetId`), retención de auditoría configurable (`FIVEK_VERDE_AUDIT_RETENTION_DAYS`) y endpoint admin `POST /admin/audit-logs/prune`.

**Implementado (2026-12-18) — funciones tipo app parkrun**
- **Retos** (`/challenges`): retos calculados por el servidor (`server/services/challenges.service.mjs`) con barras de progreso: Turista, Racha turista, Voluntario (25), Voluntario todoterreno (6 roles), Ratio voluntario (10 %), Turista voluntario y Asiduo (10 quedadas).
- **Seguimiento de voluntariado por corredor**: cada evento guarda `volunteers[{ runnerId, role }]`; el recálculo agrega `volunteerCount`, `volunteerRoles` y `volunteerCourses` por usuario y el perfil público muestra el historial de voluntariados.
- **Planificador** en la portada: próximos sábados seleccionables, guardado en el navegador (`fkv_planner`).
- **Portada personal**: saludo, quedadas y recorridos, mejor marca con recorrido, última quedada y barras de progreso hacia el siguiente hito (quedadas y voluntariado).
- **Actividades** (`/activities`): tarjetas con tiempo, posición, ritmo, age grade, número de evento, PB de recorrido y PB personal, con búsqueda y contador.
- **QR a pantalla completa** (`/qr`): QR grande, nombre, ID y botón de pantalla completa (`/barcode` abre la misma página).
- **Navegación móvil**: Inicio, Actividades, Retos, QR y Perfil; el resto de enlaces pasan a «Más».
- **Ritmo y PB de recorrido** en el historial del perfil público y nuevo endpoint autenticado `GET /api/5k-verde/me/stats`.

**Implementado (2026-12-19) — documentación, tests y seguridad**
- Documentación de cada página en `5k-verde/docs/pages.md`.
- Auditoría de seguridad de datos de usuario y admin en `5k-verde/docs/security-audit.md`.
- Flujo de envío de eventos (voluntario, director de carrera, admin) en `5k-verde/docs/event-submission-flow.md`.
- Tests unitarios para `buildRunnerStats` en `server/services/runner-stats.service.tests.mjs`.

**Pendiente (PR-5KV-14)**
- Contenido real de contacto, instalaciones, café, transporte y pasos del recorrido (primer patrocinador: Cirineos Running Club).
- Tabla oficial licenciada de age grade (los valores actuales son aproximados y no sirven para producción).
- Tests de integración con MongoDB real y monitorización de abuso.
- E2E y smoke tests en Render.
- Credenciales reales de Apple/Google Wallet y prueba en dispositivos.
- Revisión legal RGPD/LOPDGDD.

**Pendiente (PR-5KV-15 — multi-recorrido / multi-evento)**
- Soportar **múltiples recorridos/cursos** (no solo Ciudad Real - Playa Park): modelo/config por curso (`slug`, nombre, ubicación, distancia, mapa, seguridad, instalaciones), páginas y API por slug (`/course/:slug`, `/course/:slug/results/...`), y selector de curso en admin/campo.
- Asociar cada evento/edición a un `courseSlug`/`courseId` y filtrar resultados/historial por curso; evitar asumir un único curso en UI, enlaces, sync y stats.
- Índice/listado público de cursos (`/courses` o equivalente) y navegación entre cursos.
- Migración compatible: eventos existentes sin `courseSlug` se asignan al curso por defecto.

## 1. Resumen

**5K Verde** es una aplicación web independiente (con cliente de campo opcional en Android/Capacitor), desplegada en su propio proyecto Render y con su propia base de datos MongoDB. Permite organizar, cronometrar, escanear, publicar y consultar resultados de un evento comunitario gratuito, semanal, **cada sábado a las 9:00**, de **5 km por caminos de tierra** (recorrido de **una sola vuelta**), cronometrado, con aviso de coches y perros permitidos.

Evento/recorrido de referencia actual: **Ciudad Real - Playa Park** (una vuelta, ~5,02 km por caminos de tierra; no es un parque asfaltado). La plataforma debe soportar **múltiples recorridos/eventos** (PR-5KV-15), no solo este.

### 1.1 Principios del producto

- **Inclusivo y abierto:** para cualquier ritmo (correr, trotar o caminar).
- **Inspirado en parkrun, pero independiente:** replica la experiencia comunitaria/estadística (perfiles, QR personal, hitos, *age grade*, mejor marca personal) dejando claro que es una iniciativa comunitaria independiente y **no está afiliada ni licenciada por parkrun**.
- **Resultados públicos y duraderos:** los resultados y el historial son públicos y permanentes. Los usuarios normales no pueden borrar registros históricos. Las correcciones de eventos publicados son solo de administrador, quedan auditadas y recalculan estadísticas.
- **Resiliencia en meta:** el cronometraje/escaneo funciona con mala cobertura; los datos se guardan primero en local y se sincronizan por lotes.

### 1.2 Objetivos técnicos

- **Aplicación independiente:** servida bajo `/5k-verde` (páginas) y `/api/5k-verde` (API REST) por `server/standalone.mjs`, con servidor Express y MongoDB Atlas propios. El footer enlaza a Trip Dialed como patrocinador.
- **Datos aislados:** colecciones dedicadas (`fivek_verde_users`, `fivek_verde_events`, `fivek_verde_audit_logs`).
- **QR personal + fichas físicas:** cada corredor registrado tiene `runnerId` único, contraseña y QR descargable (`5KVERDE:<runnerId>`). Los participantes deben imprimir el QR o llevarlo en el móvil; también se puede guardar como pase en Apple Wallet o Google Wallet si el servidor tiene credenciales. En meta se reparten fichas de posición (`#1`, `#2`...) y se vincula el QR del corredor con la posición registrada.
- **Herramienta de campo unificada (web móvil / Capacitor Android):** cronómetro, vueltas/llegadas, escaneo QR, correcciones manuales, borrador local y subida por lotes.
- **Seguridad por defecto:** Turnstile, hash de contraseñas con `bcrypt`, tokens de recuperación hasheados, cookie de sesión `HttpOnly` firmada con HMAC, invalidación de sesiones por `sessionVersion`, protección CSRF/origin global de `/api`, validación Zod, límites de tasa y auditoría.

## 2. Arquitectura y stack

| Capa | Tecnología | Notas |
|---|---|---|
| Runtime / backend | Node.js + Express | App independiente servida en `/5k-verde` y `/api/5k-verde`. Rutas finas; la lógica va en servicios. |
| Base de datos | MongoDB Atlas + Mongoose | Base de datos propia `5k-verde` (configurable con `FIVEK_VERDE_MONGO_DB`). Colecciones: `fivek_verde_users`, `fivek_verde_events`, `fivek_verde_audit_logs`. |
| Cliente de campo / Android | Web responsive + Capacitor Android (opcional) | Mismo flujo; Capacitor añade cámara/háptica/almacenamiento nativo. Primero MVP web. |
| Auth de usuario | Cookie `HttpOnly` con token firmado HMAC-SHA256 + `bcrypt` | Login con `runnerId` + contraseña. Cookie `5kverde_session` (`sameSite=lax`, `secure` en producción, 30 días). No es un JWT estándar; no requiere `jsonwebtoken`. Token de reset aleatorio, hasheado en BD, TTL 1 h, un solo uso. |
| Acceso voluntario/director/admin | Sesión + rol (`isVolunteer`, `isRaceDirector`, `isAdmin`) | El servidor resuelve el rol desde la cookie `5kverde_session`; middlewares `requireFieldAuth`, `requireRaceDirectorFieldAuth` y `requireAdminFieldAuth`. Sin PIN ni tokens de campo. |
| Anti-bot / abuso | Cloudflare Turnstile + rate limiting | Turnstile en registro, recuperación y voluntariado (fail-closed en producción si no está configurado). Rate limits separados: auth/reset/voluntariado, self 120/min, admin-read 240/min, admin-write 60/min. |
| QR | Generación local (`qr.js`) + pases Apple/Google Wallet (`wallet.service.mjs`) + escaneo con `BarcodeDetector` del navegador | El QR no es secreto: `5KVERDE:<runnerId>`. El servidor valida la existencia del corredor al sincronizar. Fallback de entrada manual. |
| Email | Resend (`RESEND_API_KEY`, `EMAIL_FROM`) | Recuperación de contraseña y avisos de voluntariado. Sin secretos/tokens en logs. |
| Frontend | HTML5 + CSS3 + Vanilla JS ESM (`5k-verde/web/js/main.js`) | Mobile-first, tablas accesibles, búsqueda/orden en vivo. Servido directamente desde `5k-verde/web` por `server/server.js`; no pasa por el pipeline Vite de `public/`. |
| Recorrido | `5k-verde/data/course-config.json` + Leaflet/OpenStreetMap | Track GeoJSON validado con Zod. |
| Hosting | Render (`render.yaml` propio) | Proyecto Render independiente. |

## 3. Mapa de rutas

### 3.1 Páginas web (`/5k-verde`)

Las URLs siguen estilo parkrun (legibles y compartibles). También se admite despliegue bajo dominio/subdominio dedicado (ej. `southmanchester.example.com/results/2026-12-12/`) mediante configuración de base path/dominio.

1. **`/5k-verde` (Landing)** — concepto del evento, última edición, contadores globales y CTA.
2. **`/5k-verde/results/latest/`** — últimos resultados publicados.
3. **`/5k-verde/results/:yyyy-mm-dd/`** — resultados por fecha (ej. `/5k-verde/results/2026-12-12/`), estilo parkrun.
4. **`/5k-verde/results/`** (Historial de eventos) — tabla histórica de ediciones.
5. **`/5k-verde/events/:editionNumber`** — alias/canonical por edición (resuelve la página de detalle de evento; `/5k-verde/events` redirige 301 a `/5k-verde/results/`).
6. **`/5k-verde/parkrunner/:runnerId/`** — perfil público e historial del corredor (ej. `/5k-verde/parkrunner/1002966/`).
7. **`/5k-verde/me`** — perfil protegido, QR visible/descargable (SVG/PNG), pase Apple Wallet / Google Wallet si está configurado, datos/privacidad, cambio de contraseña.
8. **`/5k-verde/login`** y **`/5k-verde/register`** — acceso y registro.
9. **`/5k-verde/forgot-password`** y **`/5k-verde/reset-password/:token`** — recuperación de contraseña (el cliente lee `?token=`).
10. **`/5k-verde/volunteer`** — roles y formulario de voluntariado.
11. **`/5k-verde/about`**, **`/5k-verde/privacy`**, **`/5k-verde/terms`**.
12. **`/5k-verde/cookies`** — política de cookies.
13. **`/5k-verde/contact`** — contacto.
14. **`/5k-verde/safeguarding`** — protección de menores y salvaguarda.
15. **`/5k-verde/course` (El recorrido / información del evento)** — página pública con información práctica del circuito y de seguridad (ver sección 3.3).
16. **`/5k-verde/admin`** — UI de campo/admin con tarjeta de acceso oculta tras login, barra de sesión con rol/cierre, pestañas **Modo campo** y **Admin** (solo admin), selector de evento/recorrido (`GET /api/5k-verde/courses`), y diálogos compartidos para confirmaciones y errores. **La página por sí sola no es seguridad**; toda acción sensible exige sesión de campo/admin validada por API.

Express no es `strict routing`: las rutas con y sin barra final resuelven salvo las que tienen ruta explícita (`/me/`, `/my-profile/`). Las páginas se sirven desde `5k-verde/web` con `express.static(..., { index: false })` y el router de páginas.

### 3.2 UI de detalle de evento (tabla de finishers)

Controles:
- Búsqueda en vivo (`nombre`, `runnerId`, club) — implementada.
- Orden: posición, *age grade*, tiempo, posición por género — implementado.
- Densidad: `Detallada` / `Compacta`.
- Ayuda (`?`) explicando *Age Grade*, hitos, PB y *First Timer* — pendiente PR-5KV-13.

| Columna | Principal | Subdato (vista detallada) |
|---|---|---|
| `POSITION` | `1`, `2`, `3`... | — |
| `PARKRUNNER` | Nombre visible o `@runnerId` (enlace a perfil) | total de carreras + badge de hito |
| `GENDER` | `Male` / `Female` / `Other` / `—` | posición por género (`1/12`) |
| `AGE GROUP` | `SM20-24`, `VW45-49`, etc. | `% age grade` |
| `CLUB` | Club o vacío | — |
| `TIME` | `17:26` | `PB 17:01`, `New PB!` o `First Timer!` |

Hitos: `10`, `25`, `50`, `100`, `250`, `500`.

### 3.2.1 Tabla de historial de eventos (`/5k-verde/results/`)

| Columna | Contenido |
|---|---|
| `Event #` | Número de edición (ej. `769`) con enlace a `/5k-verde/results/:date/` (o `/events/:editionNumber`) |
| `Date` | Fecha (formato local ES, ej. `12/12/2026`) |
| `Finishers` | Total de finishers |
| `Volunteers` | Total de voluntarios |
| `Male First Finisher` | Nombre visible + tiempo (`Joshua SELFRIDGE 17:26`) |
| `Female First Finisher` | Nombre visible + tiempo (`Ailsa PARRATT 19:32`) |

Notas:
- Orden por edición descendente (más reciente primero).
- Si no hay categoría/género o no hay dato, mostrar `—`.
- La fila puede enlazar también al primer finisher de cada género.

### 3.3 Página del recorrido (`/5k-verde/course`)

Vista pública estilo "course page" (similar a parkrun), con información clara y escaneable. El contenido es configurable por admin (`5k-verde/data/course-config.json`, validado por Zod en `course-config.schemas.mjs`) pero tiene una estructura fija.

Datos reales cargados: **Ciudad Real - Playa Park**
- Distancia medida del GPX: ~5,02 km, 1 vuelta (171 puntos originales, track GeoJSON simplificado a 27 puntos).
- Centro del mapa: `38.993747, -3.909620`; salida/meta en la zona de encuentro de Playa Park (`38.987832, -3.914529` / `38.987949, -3.914605`).
- Fuente original: `propuesta 1.gpx` (Garmin Connect, no versionado en el repo; el trazado vive en `course-config.json`).

Secciones:
- **El recorrido**
  - Nombre del evento/recorrido (`course.name`), distancia (`5 km`), formato (`1 vuelta` / varias vueltas), superficie/terreno.
  - Lugar/parque, calidad del firme, avisos por lluvia/barro/hojas/charcos.
  - Nota de convivencia: caminos compartidos, ceder el paso a otros usuarios.
  - Recomendación de movilidad sostenible (ir andando/bici/transporte público; compartir coche).
- **Seguridad del evento**
  - Evento gratuito organizado por voluntarios.
  - Niños menores de 11 acompañados (a distancia de brazo) por adulto responsable.
  - Cuidado con tráfico, aparcamientos, superficies irregulares, ciclistas, perros, fauna, mantenimiento, obstáculos.
  - Participar solo si se está en condiciones de completar 5 km.
  - Si alguien tiene un problema serio, detenerse y avisar/pedir ayuda.
  - Espectadores/niños/perros fuera de la trayectoria de corredores.
  - Norma de perros: 1 perro, correa corta no extensible, bajo control; prohibido arnés de cintura; no correr con perro y carrito a la vez.
  - Carritos de bebé permitidos con precaución y saliendo en posición adecuada al ritmo.
  - Aviso de garrapatas/enfermedad de Lyme en zonas de hierba/bosque (enlace informativo).
  - Enlace a voluntariado.
- **Age Grading**
  - Explicación breve de para qué sirve y enlace a página de soporte/explicación (pendiente).
- **Mapa del recorrido**
  - **Vista de mapa OpenStreetMap + Leaflet** con el trazado del evento (polyline/GeoJSON) sobre el mapa.
  - Marcadores: salida, llegada y puntos clave opcionales (puentes, giros, avituallamiento).
  - Controles: zoom, encuadre al trazado, “abrir en OpenStreetMap”; pantalla completa pendiente.
  - Fuente del trazado: GeoJSON validado por Zod (GPX/KML/polyline codificada quedan como formatos admitidos por el esquema pero el renderer actual solo dibuja GeoJSON; pendiente parser en PR-5KV-13).
  - Fallback: imagen/mapa estático + descripción textual si falla la carga del mapa (`map.imageUrl`/`map.alt`; el renderer debe mostrar la imagen si Leaflet no está disponible — pendiente de pulir).
  - Sin API key de Google; tiles/config según la política existente del proyecto.
- **Descripción del recorrido**
  - Pasos numerados/viñetas ("gira a la derecha...", "cruza el puente...", "segunda vuelta...").
  - Puntos de referencia claros (puertas, puentes, parque infantil, carretera).
- **Instalaciones**
  - Baños, agua, puntos de encuentro, guarda-bicis/zonas recomendadas (placeholder actual: pendiente confirmar).
- **Cómo llegar**
  - **Inicio:** punto exacto de salida/llegada (pendiente confirmar punto exacto de encuentro).
  - **Transporte público:** líneas y parada recomendada.
  - **A pie/en bici:** accesos y aparcabicis.
  - **En coche:** código postal/plus code, aparcamiento recomendado, avisos de aparcamiento limitado y respeto a vecinos.
- **Café después de correr**
  - Lugar de café post-evento y nota de descuento/comunidad (opcional; placeholder actual).
- **Últimos resultados**
  - Resumen de la última edición: fecha, edición `#N`, finishers, voluntarios.
  - Tabla corta (top 10 o resumen) con enlace a “ver resultados completos” (actual: resumen + historial completo).
- **Historial de eventos**
  - Tabla de ediciones anteriores con columnas `Event #`, `Date`, `Finishers`, `Volunteers`, `Male First Finisher`, `Female First Finisher`.
  - Enlace a `/5k-verde/results/` y a cada `/5k-verde/results/:date/`.

### 3.4 Footer global (todas las páginas públicas)

Pie de página común en todas las páginas `/5k-verde/*`, con contenido configurable y adaptado a España. Implementado en el HTML de cada página y rellenado por `loadFooter()`.

**Bloque 1 — Patrocinadores / colaboradores**
- Tira de logos con enlaces (nombre, logo, URL, `alt`, orden).
- Texto opcional: “Colaboran” / “Patrocinadores”.
- Espacio reservado aunque no haya patrocinadores (evita saltos de layout).

**Bloque 2 — Enlaces legales y de contacto**
- `Contacto` (`/5k-verde/contact` o mailto configurable)
- `Privacidad` (`/5k-verde/privacy`) — RGPD/LOPDGDD
- `Cookies` (`/5k-verde/cookies`) — política de cookies + configuración
- `Términos y condiciones` (`/5k-verde/terms`)
- `Protección de menores y salvaguarda` (`/5k-verde/safeguarding`)

**Bloque 3 — Redes sociales**
- Iconos/enlaces a: Instagram, Facebook, X (Twitter), YouTube.
- Solo se muestran los configurados; abren en nueva pestaña con `rel="noopener noreferrer"`.

**Bloque 4 — Nota legal corta**
- `© {año} 5K Verde. Iniciativa comunitaria independiente, no afiliada a parkrun.`
- Localidad/provincia (España) opcional (`Ciudad Real` / `España` configurados).

**Requisitos legales/UX (España):**
- Textos legales en español (claro y accesible).
- Política de privacidad conforme RGPD/LOPDGDD (revisar legalmente antes de producción).
- Política de cookies y aviso/gestión de consentimiento cuando proceda: ahora solo hay cookies técnicas (sesión, CSRF, Turnstile/OSM si se activan); si se añaden analítica/trackers, hace falta banner/consentimiento.
- Canal de contacto visible (email o formulario; falta configurar email real).
- Página de salvaguarda con protocolo de contacto ante incidencias con menores/personas vulnerables en eventos.

**Modelo de contenido (configurable):**
```js
{
  course: { name: '', distanceKm: 5, laps: 1, terrain: '', surface: '', notes: [] },
  safety: { bullets: [] },
  map: {
    imageUrl: '', alt: '', externalRouteUrl: '',
    osm: {
      enabled: true,
      center: { lat: 38.993747, lng: -3.90962 },
      zoom: 15,
      start: { lat: 38.987832, lng: -3.914529, label: 'Salida / Meta' },
      finish: { lat: 38.987949, lng: -3.914605, label: 'Meta' },
      track: { format: 'geojson', data: { type: 'LineString', coordinates: [[]] } }
    }
  },
  description: { steps: [] },
  facilities: { bullets: [] },
  gettingThere: { start: '', publicTransport: [], onFoot: [], byCar: [] },
  postRunCoffee: { name: '', text: '' },
  footer: {
    sponsors: [{ name: '', logoUrl: '', url: '', alt: '' }],
    contact: { email: '', formUrl: '' },
    social: { instagram: '', facebook: '', x: '', youtube: '' },
    legal: { locality: '', province: 'España' }
  }
}
```


## 4. Actores y casos de uso

### 4.1 Corredor / visitante

- **UC-01 Registro:** `runnerId` único (3–20 caracteres, `[a-zA-Z0-9_-]`), contraseña (mín. 8), aceptación de Términos/Privacidad y Turnstile. `check-id` puede sugerir alternativas, pero está limitado por tasa y no expone datos sensibles.
- **UC-02 Gestionar perfil:** nombre/apellidos opcionales (máx. 60), club (máx. 80), email opcional (máx. 254, se puede borrar), género, año de nacimiento (1900–2100), privacidad `showFullName`, cambio de contraseña. Sin borrado de participaciones históricas.
- **UC-03 QR personal:** `/5k-verde/me` muestra el QR y descarga PNG con `5KVERDE:<runnerId>` (generado en cliente con `qr.js`, sin librerías externas). También ofrece pase `.pkpass` para Apple Wallet y enlace de guardado para Google Wallet si las credenciales están configuradas.
- **UC-04 Recuperar contraseña:** solicitud por `runnerId` o email; respuesta genérica (“si existe una cuenta coincidente, se enviará un email”). Token de un solo uso, hasheado, TTL 1 h. Al usarlo se incrementa `sessionVersion` y se invalidan las sesiones existentes.
- **UC-05 Consultar resultados:** navegación pública evento/perfil, filtro y orden en vivo.
- **UC-06 Voluntariado:** formulario con Turnstile que envía notificación al administrador; tratamiento mínimo de datos.

### 4.2 Voluntario / administrador

- **UC-07 Acceso de campo:** inicia sesión con una cuenta que tenga rol de voluntario, director de carrera o admin; el servidor autoriza cada petición con la cookie de sesión y el rol. No hay PIN.
- **UC-08 Cronometrar + escanear + vincular:** inicia cronómetro; registra llegada por corredor; asigna ficha física; escanea QR y vincula `runnerId`; marca `Unknown` si aplica. El borrador se autoguarda tras cada acción.
- **UC-09 Corrección manual:** insertar/editar tiempo o posición antes de publicar/sincronizar; cambios quedan en borrador local.
- **UC-10 Sincronización por lotes:** sube borrador completo (`draftId`, `editionNumber`, filas). El servidor valida, deduplica por borrador/edición/posición y responde estado por fila.
- **UC-11 Publicar/recalcular:** calcula posición por género, categoría de edad, *age grade*, PB, *First Timer*, hitos y totales. Recalculo determinista también tras la sync.
- **UC-12 Corrección admin:** el admin corrige un evento publicado (`PUT /admin/events/:editionNumber`); se marca `corrected`, se crea auditoría `event.correct` y se recalculan todas las estadísticas en orden cronológico.
- **UC-13 Exportar a WhatsApp:** genera resumen en texto plano en cliente para copiar/pegar.

## 5. Flujo de campo (offline-first)

1. **Abrir modo campo** (`/5k-verde/admin` o app Capacitor) con una sesión iniciada de voluntario, director o admin; el rol se lee de la sesión.
2. **Cargar caché local** de corredores (`GET /api/5k-verde/field/runners`) cuando haya conexión; conservar última caché en `localStorage` (`5kverde_runners_cache`) para uso offline y rellenar sugerencias del campo manual.
3. **Iniciar cronómetro** (o aplicar desfase manual).
4. **Capturar llegadas:** Lap crea `{ position, timeSeconds, tokenCode }`. Escanear QR (`5KVERDE:<runnerId>`) vincula `runnerId`; si no hay QR/cuenta, `Unknown`.
5. **Persistir borrador continuamente** en local (`draft_5k_verde_v1`) e incluir `draftId`, `editionNumber`, `date`, `locationName`, `distanceKm`, `volunteersCount`, `recordedByRunnerId`, `finishers[]`, `updatedAt`, `syncStatus`/`pendingSync`. La sesión de campo es solo la cookie del sitio; el cliente guarda un marcador `'session'` en `sessionStorage`, no un token Bearer.
6. **Revisar y sincronizar:** al tener conexión, POST por lotes a `/api/5k-verde/field/events/sync` con la cookie de sesión y CSRF. Voluntarios quedan `pending_review`; directores y admins publican directamente (excepto eventos simulados, que requieren aprobación admin con `confirmSimulated: true`). Si falla, mantener borrador y permitir reintento.
7. **Idempotencia:** reenviar el mismo `draftId`/edición con el mismo contenido no duplica finishers y devuelve resultado canónico; el mismo `draftId` con contenido distinto se rechaza (`DRAFT_CONFLICT`, 409) gracias a `draftFingerprint`.

## 6. Modelo de datos (MongoDB / Mongoose)

### 6.1 `fivek_verde_users`

```js
{
  runnerId: String,            // requerido, único, trim, 3-20, /^[a-zA-Z0-9_-]+$/
  normalizedRunnerId: String,  // requerido, único, minúsculas
  passwordHash: String,        // requerido, bcrypt, select: false
  sessionVersion: { type: Number, default: 0 }, // se incrementa al cambiar/resetear contraseña
  firstName: { type: String, default: '', trim: true, maxlength: 60 },
  lastName: { type: String, default: '', trim: true, maxlength: 60 },
  showFullName: { type: Boolean, default: true },
  email: { type: String, default: null, trim: true, lowercase: true, maxlength: 254 },
  club: { type: String, default: '', trim: true, maxlength: 80 },
  gender: { type: String, enum: ['Male', 'Female', 'Other', ''], default: '' },
  birthYear: { type: Number, min: 1900, max: 2100, default: null },
  totalRuns: { type: Number, default: 0 },
  pbSeconds: { type: Number, default: null },
  pbEventNumber: { type: Number, default: null },
  bestPosition: { type: Number, default: null },
  bestAgeGrade: { type: Number, default: null },
  resetPasswordTokenHash: { type: String, default: null, select: false }, // hash sha256, nunca token plano
  resetPasswordExpiresAt: { type: Date, default: null, select: false },
  createdAt: Date,
  updatedAt: Date
}
```

Notas: `email` es opcional; enviarlo vacío en `PUT /me` lo borra (`null`). Si se usa para reset, la respuesta debe ser genérica (sin revelar existencia). Los DTO públicos nunca exponen `passwordHash`, hash/token de reset, `sessionVersion` ni email (solo `/me` del propietario). El token de usuario incluye `sv` (sessionVersion) y `requireUser` rechaza cookies con una versión antigua.

### 6.2 `fivek_verde_events`

```js
const finisherSchema = {
  position: Number,                 // requerido, entero >= 1, único dentro del evento
  tokenCode: { type: String, default: '' }, // p. ej. P0001
  isUnknown: { type: Boolean, default: false },
  user: { type: ObjectId, ref: 'FiveKVerdeUser', default: null },
  runnerIdSnapshot: { type: String, default: 'Unknown' },
  displayNameSnapshot: { type: String, default: 'Unknown' },
  genderSnapshot: { type: String, default: '' },
  genderPosition: { type: Number, default: null },
  genderTotal: { type: Number, default: null },
  ageGroupSnapshot: { type: String, default: '' },
  ageGrade: { type: Number, default: null },
  clubSnapshot: { type: String, default: '' },
  timeSeconds: { type: Number, required: true, min: 0 },
  paceSecondsPerKm: { type: Number, required: true, min: 0 },
  isPB: { type: Boolean, default: false },
  isFirstTimer: { type: Boolean, default: false },
  userCurrentPBSeconds: { type: Number, default: null },
  userTotalRunsAtEvent: { type: Number, default: 0 }
};

{
  editionNumber: { type: Number, required: true, unique: true, min: 1 },
  draftId: { type: String, default: null, index: true }, // clave de idempotencia
  draftFingerprint: { type: String, default: null }, // hash canónico para detectar conflicto de payload
  date: { type: Date, required: true },
  timezone: { type: String, default: 'Europe/Madrid' },
  locationName: { type: String, default: '5K Verde' },
  distanceKm: { type: Number, default: 5.0 },
  volunteersCount: { type: Number, default: 1, min: 0 },
  recordedByRunnerId: { type: String, default: '' },
  notes: { type: String, default: '', maxlength: 1000 },
  finishers: [finisherSchema],
  status: { type: String, enum: ['published', 'corrected'], default: 'published' },
  createdAt: Date,
  updatedAt: Date
}
```

Invariantes:
- `editionNumber` único.
- `position` única por evento.
- un `user` no nulo solo puede aparecer una vez por evento.
- reutilizar `draftId` para la misma edición con el mismo payload devuelve resultado canónico (idempotente); payload conflictivo se rechaza (`DRAFT_CONFLICT`).
- un `draftId` usado en otra edición se rechaza (`DRAFT_CONFLICT`).
- la sync y la corrección admin terminan con `recalcAllStats()`.

### 6.3 `fivek_verde_audit_logs`

```js
{
  actorType: { type: String, enum: ['volunteer', 'admin', 'system'], required: true },
  actorRunnerId: { type: String, default: '' },
  action: { type: String, required: true }, // event.sync, event.correct, ...
  targetType: { type: String, default: '' },
  targetId: { type: String, default: '' },
  summary: { type: String, default: '' },
  metadata: { type: Object, default: {} }, // redactado, sin secretos/tokens/passwords
  createdAt: Date
}
```

## 7. Diseño de API (`/api/5k-verde`)

Todas las peticiones se validan con Zod. Las respuestas usan DTOs (nunca documentos DB en bruto). Contrato de error: `{ ok: false, error: 'CODE_MAYUSCULAS', issues?: [...] }` con estados `400` validación, `401` auth/token, `404` no encontrado, `409` conflicto (`EDITION_CONFLICT`, `DRAFT_CONFLICT`, `DUPLICATE_POSITION`, `DUPLICATE_RUNNER`, `RUNNER_ID_TAKEN`), `429 RATE_LIMITED` (con `Retry-After`), `500` error interno.

**CSRF/origin:** el router se monta en `/api/5k-verde`, dentro del middleware global `app.use('/api', createCsrfProtection(...))`. Toda mutación (`POST`/`PUT`/`DELETE`) —incluidas las pre-auth— exige `Origin`/`Referer` same-origin o el token CSRF (`GET /api/auth/csrf` + cabecera `X-CSRF-Token`). Los `GET` son de solo lectura. El cliente 5K ya envía `X-CSRF-Token` y `credentials: 'same-origin'`.

### 7.1 Auth/perfil de usuario

| Método | Endpoint | Auth | Notas |
|---|---|---|---|
| GET | `/api/5k-verde/auth/check-id/:runnerId` | Pública + rate limit (20/min) | Disponibilidad + sugerencias. Sin datos de cuenta. |
| POST | `/api/5k-verde/auth/register` | Pública + Turnstile + rate limit | Crea usuario y establece cookie `5kverde_session`. |
| POST | `/api/5k-verde/auth/login` | Pública + rate limit | Respuesta genérica ante credenciales inválidas. |
| POST | `/api/5k-verde/auth/logout` | Cookie auth + CSRF | Limpia cookie; no requiere token válido. |
| POST | `/api/5k-verde/auth/forgot-password` | Pública + Turnstile + rate limit (10/15 min) | Respuesta genérica; envía email solo si hay cuenta con email. |
| POST | `/api/5k-verde/auth/reset-password` | Pública + rate limit | Valida token hasheado + expiración; invalida al usar e invalida sesiones (`sessionVersion++`). |
| GET | `/api/5k-verde/me` | Cookie + `sessionVersion` | Perfil propio + datos para QR (sin secretos). |
| PUT | `/api/5k-verde/me` | Cookie + `sessionVersion` | Actualiza perfil/privacidad; `email: ''` lo borra. Valida límites. |
| PUT | `/api/5k-verde/me/password` | Cookie + `sessionVersion` | Verifica contraseña actual, guarda hash bcrypt, incrementa `sessionVersion` y reemite la cookie actual. |

### 7.2 Datos públicos

| Método | Endpoint | Auth | Notas |
|---|---|---|---|
| GET | `/api/5k-verde/config` | Pública | Solo `turnstileSiteKey` y `eventName`; nunca secretos. |
| GET | `/api/5k-verde/summary` | Pública | Contadores landing/última edición/récord. |
| GET | `/api/5k-verde/course` | Pública | Config/contenido público del recorrido (secciones 3.3). |
| GET | `/api/5k-verde/results/latest` | Pública | Última edición publicada. |
| GET | `/api/5k-verde/results/:date` | Pública | Resultados por fecha (`YYYY-MM-DD` real; rechaza fechas imposibles). |
| GET | `/api/5k-verde/results` | Pública | Listado histórico de ediciones. |
| GET | `/api/5k-verde/events/:editionNumber` | Pública | Alias por edición (compat). |
| GET | `/api/5k-verde/parkrunner/:runnerId` | Pública | Perfil/historial público únicamente. |
| POST | `/api/5k-verde/volunteer` | Pública + Turnstile + rate limit (10/15 min) | Envía notificación al admin; valida/sanitiza entrada. |

### 7.3 Campo/admin

| Método | Endpoint | Auth | Notas |
|---|---|---|---|
| GET | `/api/5k-verde/field/runners` | Sesión con rol de campo | Caché ligera de corredores (`runnerId`, nombre visible). |
| POST | `/api/5k-verde/field/events/sync` | Sesión con rol de campo + rate limit + CSRF | Sincronización/publicación por lotes idempotente. |
| PUT | `/api/5k-verde/admin/events/:editionNumber` | Sesión admin + rate limit (60/min escritura) + CSRF | Corrige evento (`status=corrected`); auditoría `event.correct` + recálculo completo. |
| DELETE | `/api/5k-verde/admin/news/:id`, `/volunteers/:id`, `/volunteer-roster/:id` | Sesión admin | Acciones solo admin; rate limit de escritura. |
| POST | `/api/5k-verde/admin/events/notify-results` | Sesión admin | Envío de emails solo admin; la vista previa es de director/admin. |

Nota: no se usa `Authorization: Bearer` en el cliente; la autenticación es la cookie `5kverde_session`. Al ir bajo `/api`, las mutaciones siguen pasando por CSRF/origin global. Los clientes nativos/curl deben obtener token CSRF primero o enviar `Origin` same-origin.

## 8. Reglas de cálculo

### 8.1 Categoría de edad

Calculada con `birthYear`, `gender` y fecha del evento en la zona horaria del evento (`timezone`, por defecto `Europe/Madrid`):
- Junior: `JM10` (≤10), `JM11-14`, `JM15-17` / `JW...`
- Senior: `SM18-19`, `SM20-24`, `SM25-29`, `SM30-34` / `SW...`
- Veteranos: `VM35-39`, `VM40-44`, ... `VM85-89`, `VM90+` / `VW...`
- Si falta género, el género es `Other`, o falta año de nacimiento: `ageGroup` queda vacío (`''`) y `ageGrade` `null`, sin bloquear el resultado.

### 8.2 Age grade

- Tabla estática actual: `5k-verde/data/ageGradeStandards.json` (los valores actuales son **aproximados**; documentar y sustituir por una tabla oficial licenciada, p. ej. WMA, antes de producción).
- Fórmula: `ageGrade = (standardTimeSeconds / actualTimeSeconds) * 100` (2 decimales).
- Solo se calcula cuando hay género `Male`/`Female`, edad y estándar disponible.
- El servicio lee la tabla al cargar; si el archivo falta o es inválido, devuelve `null` sin romper.

### 8.3 PB / First Timer / hitos

- **First Timer:** no hay evento completado previo.
- **New PB:** `timeSeconds` < `pbSeconds` anterior; el primer resultado establece PB pero no muestra badge “New PB”.
- **Hitos:** por total de carreras completadas (`10/25/50/100/250/500`).
- **Recalculo:** tanto la sync como la corrección admin ejecutan `recalcAllStats()` en orden cronológico (fecha + edición), recalculando snapshots, posiciones por género, PB, First Timer, hitos y agregados de usuario. La acción admin queda auditada.

## 9. Seguridad, privacidad y cumplimiento

- **Validación:** esquemas Zod para params/query/body; límites estrictos de longitud, tamaño de arrays (máx. 5000 finishers), número de finishers, rangos de tiempo, distancia (0–100 km) y fechas reales.
- **Auth:** contraseñas bcrypt (coste 12), cookie HMAC `HttpOnly` con `sameSite=lax` y `secure` en producción, sin PIN ni tokens de campo, invalidación de sesiones por `sessionVersion` tras cambio/reset de contraseña.
- **CSRF/origin:** aplicado por el middleware global de `/api` de Trip Dialed a todas las mutaciones, incluidas pre-auth y las del módulo 5K.
- **Rate limiting:** auth/registro/check-id y reset/voluntariado, `5kv-self` (120/min), `5kv-admin-read` (240/min), `5kv-admin-write` (60/min). Los buckets usan memoria por defecto o Mongo compartido con `FIVEK_VERDE_RATE_LIMIT_STORE=mongo`.
- **Anti-enumeración:** respuestas genéricas en login/reset; `check-id` solo disponibilidad (con rate limit).
- **Secretos:** solo en env; nunca commitear/loguear/devolver secretos, tokens ni enlaces de reset. Los logs 5K redactan PII y tokens; los errores 5K no devuelven detalles internos. Los emails completos de voluntarios solo se devuelven a admin; directores reciben `emailMasked`.
- **XSS/salida segura:** escapar/renderizar como texto; no inyectar valores de usuario en HTML/atributos/handlers inline; el cliente usa `esc()` en interpolaciones. Revisar `<img src>` de patrocinadores (URLs configuradas por admin; validar protocolo http/https antes de render).
- **Privacidad:** el perfil público solo muestra campos consentidos; email nunca público. Privacidad/Términos explican resultados deportivos públicos, identificador QR, retención y corrección.
- **Auditoría:** sincronizaciones (`event.submit_review`, `event.publish_sync`), correcciones admin (`event.correct`), solicitudes de voluntariado (`volunteer_request.accept/decline`) y cambios de acceso (`access.volunteer_grant/revoke`, `access.race_director_grant/revoke`) se registran en `fivek_verde_audit_logs`; un fallo de auditoría no oculta el evento guardado (revisar monitorización operativa).

## 10. Estructura real de implementación

```text
5k-verde/
  server/
    index.mjs                 # createFiveKVerdeApiRouter / createFiveKVerdePagesRouter
    routes/                   # auth.routes.mjs, public.routes.mjs, field.routes.mjs, pages.routes.mjs
    services/                 # auth, field-auth, sync, recalc, stats, turnstile
    schemas/                  # auth, profile, sync, course-config (Zod)
    models/                   # FiveKVerdeUser, FiveKVerdeEvent, FiveKVerdeAuditLog
    middleware/               # field-auth.mjs, rate-limit.mjs
    repositories/             # events.repo.mjs, users.repo.mjs, audit.repo.mjs (+ tests de contrato)
    *.tests.mjs               # tests unitarios con node:test
  web/
    *.html                    # páginas públicas, auth, admin
    css/fivek-verde.css
    js/main.js                # cliente único (auth, perfil, campo, sync, footer, course)
    js/event-table.js         # búsqueda/orden pura de finishers (+ tests)
    js/qr.js                  # generador QR local version 3-M + SVG/PNG (+ tests)
    js/course-track.js        # GeoJSON/GPX/encoded_polyline (+ tests)
    sw.js                     # service worker de shell (incluye módulos JS) + hook Background Sync
  data/
    ageGradeStandards.json    # tabla aproximada (sustituir por licenciada)
    course-config.json        # Ciudad Real - Playa Park (GeoJSON, footer, safety...)
```

El módulo NO se edita en `public/`: se sirve directamente desde `5k-verde/web` mediante `server/server.js`. `server/server.js` monta `/api/5k-verde` y `/5k-verde` e inyecta `sendPasswordResetEmail`/`sendVolunteerEmail`.

## 11. Variables de entorno

```env
# 5K Verde
FIVEK_VERDE_JWT_SECRET=replace-with-long-random-secret
# Destinatario del formulario de voluntariado (si falta, cae a ADMIN_EMAIL)
FIVEK_VERDE_VOLUNTEER_EMAIL=voluntarios@example.com

# Turnstile (si falta en producción, registro/forgot/voluntariado fallan cerrados)
TURNSTILE_SECRET_KEY=replace-with-turnstile-secret
TURNSTILE_SITE_KEY=replace-with-turnstile-site-key

# Email (Resend)
EMAIL_PROVIDER=resend
EMAIL_API_KEY=replace-with-email-api-key
EMAIL_FROM="5K Verde <no-reply@example.com>"

# App
NODE_ENV=production
APP_BASE_URL=https://<tu-proyecto-5k>.onrender.com

# Opcional: rate limits compartidos entre instancias (Mongo TTL)
FIVEK_VERDE_RATE_LIMIT_STORE=mongo
```

Notas:
- `FIVEK_VERDE_ADMIN_EMAIL` figuraba en versiones anteriores de la spec, pero el código no lo lee; usar `FIVEK_VERDE_VOLUNTEER_EMAIL` (o `ADMIN_EMAIL` como fallback).
- `FIVEK_VERDE_FIELD_TOKEN_SECRET` ya no se usa: el acceso de campo/dirección/admin depende solo de la cookie de sesión y del rol.
- `NODE_ENV=production` es obligatorio para cookie `secure` y Turnstile fail-closed.
- `FIVEK_VERDE_RATE_LIMIT_STORE=mongo` activa el almacén compartido de rate limits en la colección `fivek_verde_rate_limits`; si no se define, usa memoria por instancia.

## 12. Plan de rollout recomendado

1. **MVP web (mayormente hecho):** registro/login/perfil/recuperación, eventos/resultados/perfiles públicos, endpoint de sync/publicación, auditoría, recorrido real Ciudad Real - Playa Park.
2. **MVP campo (hecho parcial):** cronómetro + escaneo QR + borrador local + sync por lotes + reintento offline; pulir caché de corredores offline y QR descargable.
3. **Hardening (hecho parcial):** CSRF/origin global, rate limits (incl. sync/admin), validación estricta, invalidación de sesiones, recálculo determinista, tests unitarios. Pendiente: tests con MongoDB real, rate limit compartido, monitorización.
4. **Fase 2 (pendiente):** empaquetado Capacitor Android, háptica/cámara pulida, exportación WhatsApp, densidad/ayuda de tabla, contenido real de patrocinadores/contacto/instalaciones.

## 13. Criterios de aceptación (mínimo)

- Un corredor puede registrarse, iniciar sesión, ver/descargar su QR (`5KVERDE:<runnerId>`) y recuperar contraseña (si configuró email). El QR se puede guardar como pase en Apple Wallet o Google Wallet cuando el servidor tiene credenciales.
- Cambiar o restablecer la contraseña invalida las cookies/sesiones anteriores.
- Un voluntario puede capturar llegadas offline, escanear/vincular QR y sincronizar una vez.
- La sync es idempotente; rechaza duplicados de posición/corredor, conflicto de edición y conflicto de payload con el mismo `draftId`.
- La sync acepta `timezone`, `locationName`, `distanceKm` y rechaza fechas inválidas.
- La página pública del evento muestra posiciones, posiciones por género, categoría/*age grade*, PB/*First Timer* correctos y permite búsqueda/orden.
- Existe una página pública del recorrido con mapa Ciudad Real - Playa Park (OpenStreetMap/Leaflet + GeoJSON), descripción, seguridad y cómo llegar.
- La página del recorrido incluye últimos resultados y acceso al historial de eventos.
- Todas las páginas públicas incluyen footer global con patrocinadores, enlaces legales/contacto (adaptados a España) y redes sociales.
- Una corrección admin marca el evento como `corrected`, recalcula estadísticas afectadas y deja registro de auditoría `event.correct`.
- No hay fugas de secretos/tokens/PII en logs ni en DTOs públicos.
- Todos los endpoints mutantes están validados, con rate limit y CSRF/origin global.

## 14. PRs para completar el spec

Estado: `TODO` / `DOING` / `DONE`.

### PR-5KV-01 — Base de módulo y rutas (DONE)
- [x] Carpeta `5k-verde/` (server/web/data) y spec en `docs/`.
- [x] Router API+pages montado en `server/server.js`.
- [x] Rutas estilo parkrun: `/results/`, `/results/latest/`, `/results/:date/`, `/parkrunner/:runnerId/`.
- [x] Smoke test de router (validación/auth sin DB) en `5k-verde/server/index.tests.mjs`.
- [x] Test de montaje con middleware global CSRF/origin (`mount.tests.mjs`); sesión completa con MongoDB real pendiente en PR-5KV-03.

### PR-5KV-02 — Modelos, esquemas y repositorios (DOING)
- [x] Modelos Mongoose base (`fivek_verde_users/events/audit_logs`), con `sessionVersion` y `draftFingerprint`.
- [x] Esquemas Zod auth, profile, sync/admin, course-config; límites alineados con el modelo; fechas reales.
- [x] DTOs públicos básicos en rutas (sin email ni secretos en perfiles públicos).
- [x] Tests unitarios de schemas (auth/profile/sync/course-config).
- [x] Repositorios separados reales (`events.repo.mjs`, `users.repo.mjs`) con tests de contrato.
- [x] Índices finales en modelos (`email`, `simulated`, `date+editionNumber`, `createdAt`, `targetType+targetId`) con test.
- [x] Tests de repositorio con MongoDB real (opt-in `FIVEK_VERDE_TEST_MONGO_URI`, base temporal limpiada al terminar).

### PR-5KV-03 — Auth de corredor (DONE parcial)
- [x] Registro/login/logout con cookie HMAC `HttpOnly` (nombre `5kverde_session`).
- [x] `check-id` con sugerencias básicas y rate limit.
- [x] Perfil `/me` + cambio de contraseña; email borrable; límites alineados.
- [x] Reset password (token hasheado, TTL 1h, un solo uso, respuesta genérica; email cableado en `server.js`).
- [x] `sessionVersion` en token y usuario; cambio/reset invalida sesiones anteriores; `requireUser` usa el `env` inyectado.
- [x] Turnstile verificación servidor (fail-closed en producción si no está configurado) + endpoint público de config (solo site key).
- [x] Rate limits básicos en auth/forgot/reset/check-id.
- [x] Tests unitarios de token/sessionVersion/publicUser; smoke de validación sin DB.
- [x] Tests de integración auth/registro/login/reset con MongoDB real; CSRF/rate limit cubiertos por tests de router/middleware.

### PR-5KV-04 — API pública y páginas de resultados (DOING)
- [x] `GET /api/5k-verde/config`, `/summary`, `/results`, `/results/latest`, `/results/:date` (valida fecha real), `/events/:editionNumber`, `/parkrunner/:runnerId`, `/course`.
- [x] Frontend básico: landing, historial, detalle por fecha, perfil, curso.
- [x] Búsqueda y orden en vivo en la tabla de detalle (`event-table.js`, con tests).
- [x] Densidad `Detallada`/`Compacta`, ayuda `?` y estados vacíos.
- [x] Tests E2E de tabla de resultados (ayuda, densidad, búsqueda, orden), registro, recorrido con mapa/km/flechas/patrocinador y campo offline/sync (`e2e/fivek-verde.spec.mjs`).
- [x] `GET /api/5k-verde/courses` y selector de evento/recorrido; nombre del recorrido y enlace en el detalle del evento; filas del historial y auditoría pulsables.

### PR-5KV-05 — Campo: auth por sesión/rol y sincronización idempotente (DONE parcial)
- [x] Auth de campo/dirección/admin solo por cookie de sesión y rol; sin PIN ni tokens de campo.
- [x] `POST /field/events/sync` idempotente (`draftId` + `draftFingerprint`), validación y dedupe de posición/corredor.
- [x] `GET /field/runners` lista ligera.
- [x] `PUT /admin/events/:editionNumber` (solo admin) reutiliza el constructor de finishers, marca `corrected`, audita `event.correct` y recalcula.
- [x] Rate limit en verify PIN, sync (30/min) y admin update (20/min).
- [x] Tests unitarios de fingerprint/dedupe/normalización y schemas.
- [x] Admin puede sobrescribir una edición existente desde sync (corrección auditada); voluntarios siguen recibiendo `EDITION_CONFLICT`.
- [x] `POST /admin/simulate-runners` siembra perfiles `SIM01`–`SIM08` y evita sobrescribir cuentas reales con esos IDs.
- [x] Tests de integración de idempotencia, conflictos, permiso admin y sobrescritura con MongoDB real.

### PR-5KV-06 — Estadísticas y recálculo (DONE parcial)
- [x] Categorías de edad tipo parkrun (`JM10`, `SM20-24`, `VM35-39`, `VW45-49`, `VW90+`; `Other`/sin género → vacío).
- [x] Tabla de age grade en `5k-verde/data/ageGradeStandards.json` (aproximada; sustituir por licenciada).
- [x] PB, First Timer, posiciones por género; recálculo determinista tras sync y edición admin.
- [x] Hitos `10/25/50/100/250/500` en API/perfil + tests.
- [x] Tests golden de `recalcStatsFromEvents` y stats.
- [ ] Tabla oficial licenciada (WMA u otra) con fuente/licencia documentada.

### PR-5KV-07 — Página de recorrido, mapa y footer (DONE)
- [x] Config de course/footer (`5k-verde/data/course-config.json`) validada por Zod; `course.name` incluido.
- [x] OpenStreetMap/Leaflet + track GeoJSON real de Ciudad Real - Playa Park (~5,02 km) + marcadores salida/meta + enlace a OSM.
- [x] Footer global (patrocinadores, legal ES, redes) en todas las páginas; páginas legales/contacto/safeguarding base ES.
- [x] Tests de validación de config (`course-config.schemas.tests.mjs`).
- [x] Renderer para GeoJSON, GPX y `encoded_polyline` (`course-track.js` + tests); fallback a imagen estática/texto; botón de pantalla completa.
- [x] Sección de Age Grading explicada en la página del recorrido.
- [ ] Contenido real de patrocinadores/contacto/instalaciones/café/transporte (movido a PR-5KV-14).

### PR-5KV-08 — UI de campo offline (DONE parcial)
- [x] Cronómetro/laps/local draft (`draft_5k_verde_v1`) en `main.js`.
- [x] Escáner QR `5KVERDE:<runnerId>` (BarcodeDetector, fallback manual).
- [x] Export WhatsApp.
- [x] Sync manual con token de campo + CSRF.
- [x] Reintento automático al volver online (`pendingSync`) + hook Background Sync.
- [x] Service worker básico de shell estático (`/5k-verde/sw.js`).
- [x] Caché local de corredores (`/field/runners`) en `5kverde_runners_cache` + sugerencias en el campo manual.
- [x] QR visible/descargable en `/5k-verde/me` (`qr.js`, SVG y PNG).
- [x] Limpiar stubs TODO (`stopwatch.js`, `qr-scanner.js`, `middleware/turnstile.mjs`) y cachear los módulos JS en el service worker (v2).
- [x] Checklist manual de campo offline/sync en `docs/runbooks/5k-verde.md`.
- [x] E2E automatizado de campo offline/sync y simulación de evento completada por admin (8 corredores ficticios y envío) (`e2e/fivek-verde.spec.mjs`).
- [x] Ficha de evento colapsable, pestañas Cronómetro/Llegadas/Escáner QR, edición en línea de posición/tiempo/runner/token, diálogos de confirmación/error y service worker con CSS cache-first para evitar FOUC.

### PR-5KV-09 — Email y formularios (DOING)
- [x] Hook de email para reset password (usa `emailService` del servidor).
- [x] Forgot/reset UI + tokens; invalida sesiones al resetear.
- [x] Endpoint voluntariado con Turnstile/rate limit (envío email configurable; `FIVEK_VERDE_VOLUNTEER_EMAIL`/`ADMIN_EMAIL`).
- [x] Tests de no fuga en DTOs: `publicUser` y `runnerDto` ocultan hashes, tokens, `sessionVersion`, email público y campos internos.
- [x] Plantillas de email 5K (`email.service.mjs`) con escape HTML/texto y tests; logs operativos `5kverde.*` redactados (`log.service.mjs` + tests).
- [ ] Configuración real de remitente/destinatario y plantilla definitiva con contenido real.

### PR-5KV-10 — Hardening y lanzamiento (DOING)
- [x] CSRF/origin heredado del middleware global `/api`; rate limits básicos + sync/admin; validación Zod.
- [x] `sessionVersion` para invalidar sesiones; PIN en tiempo constante; límites de esquema alineados.
- [x] Tests unitarios de servicios/schemas + smoke test de router (validación/auth sin DB).
- [x] Rate limiter poda buckets caducados y tiene helper de reset + tests (`rate-limit.tests.mjs`).
- [x] Rate limiter con almacén compartido opcional en Mongo (`rate-limit-store.mjs`, TTL, fallback a memoria, tests).
- [x] Runbook de despliegue/env/operación en `docs/runbooks/5k-verde.md`.
- [x] Logs operativos 5K redactados (`log.service.mjs`, eventos `5kverde.*`, sin runnerId/email/token) y tests.
- [x] Bloqueos de rate limit registrados (`5kverde.rate_limit.blocked`) y visor de auditoría admin (`GET /admin/audit-logs` + UI en modo campo).
- [x] Política de retención de auditoría (`FIVEK_VERDE_AUDIT_RETENTION_DAYS`, default 180) y endpoint admin `POST /admin/audit-logs/prune` con test de repositorio.
- [x] Endpoint de salud `GET /api/5k-verde/health` y guía de monitorización; [ ] activar alertas externas en el proveedor.
- [x] Script de smoke reutilizable (`scripts/smoke-5k-verde.mjs`, `npm run smoke:5k-verde`) probado en local.
- [ ] Ejecutar smoke contra Render tras desplegar (ejecutado 2026-12-16: 11/13; `/health` y `/courses` dieron 404 en el despliegue actual; repetir tras desplegar).

### PR-5KV-11 — Sesión, validación y hardening de auth (DONE)
- [x] `sessionVersion` en `FiveKVerdeUser` y en el token de usuario; `requireUser` verifica versión y `env` inyectado.
- [x] `PUT /me/password` incrementa versión y reemite cookie actual; reset de contraseña incrementa versión.
- [x] PIN en tiempo constante; middleware de campo con `env` inyectado.
- [x] Esquema de perfil alineado con el modelo (60/60/80/254), email borrable (`''` → `null`), `marketingOptIn` rechazado.
- [x] Fechas reales en sync/admin y `/results/:date`; `adminEventUpdateSchema` sin `draftId`.
- [x] Tests: auth, field-auth, profile schemas, sync schemas, fechas.

### PR-5KV-12 — Integridad de sync y corrección admin (DONE)
- [x] `draftFingerprint` en evento y detección de conflicto de payload con mismo `draftId`.
- [x] Recalculo determinista `recalcAllStats()` tras sync y corrección admin (elimina agregados forward-only).
- [x] Constructor compartido de finishers; admin marca `status: 'corrected'`, audita `event.correct`.
- [x] Rate limits de sync (30/min) y admin update (20/min).
- [x] Campos `timezone`, `locationName`, `distanceKm` aceptados por schema y aplicados al evento.
- [x] Tests: sync.service (fingerprint/dedupe/build), sync schemas.
- [x] Tests de integración con MongoDB real de idempotencia, conflictos y corrección admin (`integration.mongo.tests.mjs`, opt-in).

### PR-5KV-13 — Recorrido real y experiencia de resultados (DONE)
- [x] Cargar GPX `propuesta 1.gpx` como GeoJSON en `course-config.json` (Ciudad Real - Playa Park, ~5,02 km, 27 pts).
- [x] Centro/salida/meta del mapa y nombre del recorrido mostrados en `/5k-verde/course`.
- [x] Búsqueda, orden en vivo y densidad detallada/compacta de finishers + ayuda desplegable.
- [x] Rediseño UI/UX responsive y accesible de todas las páginas (CSS propio, skip links, focus visible, objetivos táctiles 44 px, formularios con autocomplete y `role=status`).
- [x] Sección de café post-evento, transporte público y Age Grading en la página del recorrido (contenido configurable).
- [x] QR visible/descargable en `/me` (`qr.js` local, SVG en pantalla y PNG descargable) + pases Apple Wallet (`.pkpass`) y Google Wallet (credenciales por entorno).
- [x] Fallback de mapa con imagen estática/texto, soporte GPX/encoded_polyline y pantalla completa.
- [ ] Contenido real de instalaciones, café, transporte y pasos (movido a PR-5KV-14).

### PR-5KV-14 — Lanzamiento y operación (DOING)
- [x] Docs de despliegue, variables de entorno y runbook de correcciones (`docs/runbooks/5k-verde.md`).
- [ ] Tabla de age grade licenciada con fuente/licencia en el repo.
- [x] Repositorios reales (`users.repo`, `events.repo`) con tests de contrato e integración MongoDB real opt-in (`integration.mongo.tests.mjs`: auth/reset/sync).
- [x] Rate limit compartido opcional (`FIVEK_VERDE_RATE_LIMIT_STORE=mongo`) con tests; endpoint de salud listo para monitorización; [ ] alertas externas configuradas en el proveedor.
- [x] Tests E2E de campo offline/sync, simulación, reset y recorridos (`e2e/fivek-verde.spec.mjs`) + integración MongoDB opt-in (`integration.mongo.tests.mjs`); [ ] smoke en Render tras desplegar (11/13 el 2026-12-16; faltan `/health` y `/courses` en el despliegue actual).
- [ ] Contenido real del recorrido: patrocinadores, contacto, instalaciones, café, transporte y pasos.
- [ ] Revisión legal RGPD/LOPDGDD, cookies y salvaguarda.
- [ ] Configurar credenciales reales de Apple Wallet y Google Wallet y probar los pases en dispositivos.
- [x] Limpieza de stubs TODO y revisión de cobertura (E2E completo: 8/8).

