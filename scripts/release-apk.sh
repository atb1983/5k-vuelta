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
  NOTES="APK de produccion para Android (firmado). Instalalo en el movil; si Android lo pide, permite instalar apps desconocidas."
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
    NOTES="${NOTES} Descarga directa: https://github.com/${REPO}/releases/latest"
    gh release create "$TAG" "$STAGED_APK" -R "$REPO" --title "$TITLE" --notes "$NOTES" --latest
  else
    gh release create "$TAG" "$STAGED_APK" -R "$REPO" --title "$TITLE" --notes "$NOTES" --prerelease --latest=false
  fi
fi

if [ "$MODE" = "prod" ]; then
  gh release edit "$TAG" -R "$REPO" --latest
  echo "Published (latest): https://github.com/${REPO}/releases/latest  (asset ${ASSET})"
else
  echo "Published (pre-release): https://github.com/${REPO}/releases/tag/${TAG}"
fi
