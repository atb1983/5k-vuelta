#!/usr/bin/env bash
# Build an Android APK and publish it to GitHub Releases.
#
# Usage:
#   bash scripts/release-apk.sh test   # debug/test APK -> pre-release tag test-YYYYMMDD-HHMMSS
#   bash scripts/release-apk.sh prod   # signed release APK -> latest release v<versionName>
#
# The website "Descargar APK Android" button and QR point to
# https://github.com/<owner>/<repo>/releases/latest, so only the PROD
# release is marked as latest. Test builds are published as pre-releases.
#
# Needs: gh CLI logged in (gh auth login or GH_TOKEN), and for prod a
# signing config in android/keystore.properties (see README).
set -euo pipefail

MODE="${1:-}"
case "$MODE" in
  test|prod) ;;
  *) echo "usage: bash scripts/release-apk.sh test|prod" >&2; exit 2 ;;
esac

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"
GRADLE="$ANDROID_DIR/app/build.gradle"

VERSION_CODE="$(grep -E '^[[:space:]]*versionCode[[:space:]]' "$GRADLE" | head -1 | awk '{print $2}')"
VERSION_NAME="$(grep -E '^[[:space:]]*versionName[[:space:]]' "$GRADLE" | head -1 | sed -E 's/.*"([^"]+)".*/\1/')"
VERSION_CODE="${VERSION_CODE:-1}"
VERSION_NAME="${VERSION_NAME:-1.0}"

# A prod release must keep the web build and APK on the same version. The
# minimum supported version in server/app-version.mjs may stay older so users
# are not forced to update after every small release.
if [ "$MODE" = "prod" ]; then
  WEB_VERSION="$(sed -nE "s/^export const WEB_VERSION = '([^']+)'.*/\1/p" "$ROOT_DIR/web/js/main.js" | head -1)"
  SERVER_MIN="$(sed -nE "s/^export const MIN_CLIENT_VERSION = '([^']+)'.*/\1/p" "$ROOT_DIR/server/app-version.mjs" | head -1)"
  if [ "$WEB_VERSION" != "$VERSION_NAME" ]; then
    echo "error: app and web versions are not in sync for a prod release." >&2
    echo "  android/app/build.gradle versionName: ${VERSION_NAME}" >&2
    echo "  web/js/main.js WEB_VERSION: ${WEB_VERSION:-missing}" >&2
    echo "Update web/js/main.js (WEB_VERSION) to ${VERSION_NAME} and retry." >&2
    exit 1
  fi
  if [ -z "$SERVER_MIN" ] || ! node -e "const a='${SERVER_MIN}'.split('.').map(Number), b='${VERSION_NAME}'.split('.').map(Number); process.exit((a[0]||0)!==(b[0]||0)?((a[0]||0)<(b[0]||0)?0:1):(a[1]||0)!==(b[1]||0)?((a[1]||0)<(b[1]||0)?0:1):((a[2]||0)<=(b[2]||0)?0:1));"; then
    echo "error: MIN_CLIENT_VERSION (${SERVER_MIN:-missing}) cannot be newer than the release version (${VERSION_NAME})." >&2
    exit 1
  fi
fi

if [ "$MODE" = "prod" ]; then
  if [ ! -f "$ANDROID_DIR/keystore.properties" ]; then
    echo "error: android/keystore.properties missing. A production APK must be signed." >&2
    echo "Create it (see README: Instalar la app y publicar el APK) and retry." >&2
    exit 1
  fi
  bash "$ROOT_DIR/scripts/build-apk.sh" assembleRelease
  APK="$ANDROID_DIR/app/build/outputs/apk/release/app-release.apk"
  TAG="v${VERSION_NAME}"
  ASSET="5k-verde-android.apk"
  TITLE="5K La Vuelta Verde ${TAG} (build ${VERSION_CODE})"
  NOTES="$(cat <<'EOF'
## 5K La Vuelta Verde para Android

APK oficial, firmado y listo para instalar. Todavía no está en Google Play porque la cuenta de desarrollador tiene un coste. Por eso Android puede avisarte de que la app no viene de la tienda. Es normal: el APK está firmado por el proyecto.

### Descargar

- **Descarga directa:** [5k-verde-android.apk](https://github.com/REPO_PLACEHOLDER/releases/latest/download/5k-verde-android.apk)
- También puedes usar el archivo `5k-verde-android.apk` de esta release (en “Assets”).

### Instalar en 4 pasos

1. Descarga el APK en tu móvil Android.
2. Abre el archivo descargado.
3. Si Android pide permiso, toca **Configuración** y activa **Permitir desde esta fuente**. Vuelve y pulsa **Instalar**.
4. Si Play Protect avisa, toca **Más detalles** y luego **Instalar de todos modos**.
5. Abre la app **5K La Vuelta Verde** e inicia sesión.

### Guía visual

![Permitir apps desconocidas](https://raw.githubusercontent.com/REPO_PLACEHOLDER/main/web/img/android-instalar-desconocidas.png)

![Continuar con Play Protect](https://raw.githubusercontent.com/REPO_PLACEHOLDER/main/web/img/android-play-protect.png)

Las pantallas cambian según el fabricante, pero los botones clave suelen ser **Configuración → Permitir desde esta fuente** y **Más detalles → Instalar de todos modos**.

### Si ya tenías la app

- Si instalas encima de una versión anterior, Android normalmente conserva tus datos.
- La build de prueba (`es.lavueltaverde.app.test`) es otra app y se puede tener instalada a la vez.

### Seguridad

- Descarga el APK solo desde las releases oficiales del proyecto.
- No instales APKs modificados por terceros.
- No desactives Play Protect de forma permanente.
- Si tienes dudas, abre una incidencia: https://github.com/REPO_PLACEHOLDER/issues

### Notas técnicas

- Versión: `VERSION_NAME_PLACEHOLDER` (build `VERSION_CODE_PLACEHOLDER`)
- Paquete: `es.lavueltaverde.app`
- Firma: release (firmada por el proyecto)
EOF
)"
  NOTES="${NOTES//REPO_PLACEHOLDER/atb1983/5k-vuelta}"
  NOTES="${NOTES//VERSION_NAME_PLACEHOLDER/${VERSION_NAME}}"
  NOTES="${NOTES//VERSION_CODE_PLACEHOLDER/${VERSION_CODE}}"
else
  bash "$ROOT_DIR/scripts/build-apk.sh" assembleDebug
  APK="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
  TAG="test-$(date +%Y%m%d-%H%M%S)"
  ASSET="5k-verde-test.apk"
  TITLE="5K La Vuelta Verde test build ${VERSION_NAME}-test (build ${VERSION_CODE})"
  NOTES="APK de prueba (debug). Usa el id es.lavueltaverde.app.test, asi que se instala como app separada de la de produccion."
fi

if [ ! -f "$APK" ]; then
  echo "error: APK not found: $APK" >&2
  exit 1
fi

if ! command -v gh >/dev/null 2>&1; then
  echo "APK built: $APK" >&2
  echo "error: GitHub CLI (gh) not found. Install it: brew install gh" >&2
  exit 1
fi
if ! gh auth status >/dev/null 2>&1; then
  echo "APK built: $APK" >&2
  echo "error: gh is not logged in. Run: gh auth login  (or set GH_TOKEN), then retry." >&2
  exit 1
fi

REPO="$(gh repo view --json nameWithOwner -q .nameWithOwner)"
# Copy to a stable asset filename (gh uses the file name as the asset name).
STAGE_DIR="$(mktemp -d)"
trap 'rm -rf "$STAGE_DIR"' EXIT
cp "$APK" "$STAGE_DIR/$ASSET"
STAGED_APK="$STAGE_DIR/$ASSET"
echo "Publishing ${ASSET} to ${REPO} (${TAG})..."

if gh release view "$TAG" -R "$REPO" >/dev/null 2>&1; then
  gh release upload "$TAG" "$STAGED_APK" -R "$REPO" --clobber
else
  if [ "$MODE" = "prod" ]; then
    gh release create "$TAG" "$STAGED_APK" -R "$REPO" --title "$TITLE" --notes "$NOTES" --latest
  else
    gh release create "$TAG" "$STAGED_APK" -R "$REPO" --title "$TITLE" --notes "$NOTES" --prerelease --latest=false
  fi
fi

if [ "$MODE" = "prod" ]; then
  gh release edit "$TAG" -R "$REPO" --latest
  echo "Published (latest): https://github.com/${REPO}/releases/latest  (asset ${ASSET})"
  echo "Minimum supported client version stays at ${SERVER_MIN}; raise it in server/app-version.mjs only when older app builds must be blocked."
else
  echo "Published (pre-release): https://github.com/${REPO}/releases/tag/${TAG}"
fi
