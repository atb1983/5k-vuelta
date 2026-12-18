#!/usr/bin/env bash
# build-apk.sh — one-command Android debug APK build for the mobile shell.
#
# Why this exists: the repo's system default JDK is often Java 8, but AGP 8.x
# requires JDK 17+. Homebrew JDKs live outside /Library/Java/JavaVirtualMachines,
# so /usr/libexec/java_home cannot find them. This script probes for an
# AGP-compatible JDK (validating the version of every candidate), writes
# local.properties when missing or stale, then runs the Gradle wrapper.
#
# Usage:
#   bash scripts/build-apk.sh                 # assembleDebug (default)
#   bash scripts/build-apk.sh assembleRelease # pass any Gradle task through
#
# Output APK: android/app/build/outputs/apk/debug/app-debug.apk
# Requires the Capacitor Android project (npm run android:add) and Android SDK.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="$ROOT_DIR/android"

# --- 1. Locate an AGP-compatible JDK -----------------------------------------
# AGP 8.x/JDK image transforms are reliable with LTS JDK 17 or 21. Newer JDKs
# (e.g. 26) can break Android SDK jlink transforms (core-for-system-modules.jar).
jdk_major() {
  local home="$1"
  [[ -n "$home" && -x "$home/bin/java" ]] || return 1
  local ver
  ver="$("$home/bin/java" -version 2>&1 | awk -F '"' '/version/ {print $2; exit}')"
  [[ -n "$ver" ]] || return 1
  if [[ "$ver" == 1.* ]]; then echo "${ver#1.}" | awk -F. '{print $1}'; else echo "$ver" | awk -F. '{print $1}'; fi
}

agp_compatible_jdk() {
  local home="$1"
  local major
  major="$(jdk_major "$home" 2>/dev/null || true)"
  [[ "$major" =~ ^[0-9]+$ ]] || return 1
  # Accept 17-23; prefer 21/17 via candidate order. 24+ is untested with this AGP/SDK combo.
  [ "$major" -ge 17 ] && [ "$major" -le 23 ]
}

find_java() {
  # Explicitly set JAVA_HOME wins only if AGP-compatible. A global JAVA_HOME
  # pointing at Java 8 or a too-new JDK (e.g. 26) is exactly what we must escape.
  if agp_compatible_jdk "${JAVA_HOME:-}"; then
    echo "$JAVA_HOME"
    return 0
  fi
  # Prefer LTS JDKs known to work well with AGP 8.x and Android SDK transforms.
  for cand in \
    /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk@22/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk@23/libexec/openjdk.jdk/Contents/Home \
    /opt/homebrew/opt/openjdk/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home \
    /usr/local/opt/openjdk/libexec/openjdk.jdk/Contents/Home
  do
    if agp_compatible_jdk "$cand"; then
      echo "$cand"
      return 0
    fi
  done
  # macOS java_home with an explicit 17+ minimum, but still validate AGP compatibility.
  if command -v /usr/libexec/java_home >/dev/null 2>&1; then
    local found
    for v in 21 17 22 23; do
      if found="$(/usr/libexec/java_home -v "$v" 2>/dev/null)" && agp_compatible_jdk "$found"; then
        echo "$found"
        return 0
      fi
    done
  fi
  # Portable fallback: any `java` on PATH (validated like the rest).
  if command -v java >/dev/null 2>&1; then
    local real_home
    if real_home="$(dirname "$(dirname "$(command -v java)")")" && agp_compatible_jdk "$real_home"; then
      echo "$real_home"
      return 0
    fi
  fi
  return 1
}

JAVA_HOME="$(find_java)" || {
  cur="${JAVA_HOME:-}"
  cur_ver=""
  if [[ -n "$cur" && -x "$cur/bin/java" ]]; then cur_ver=" (current JAVA_HOME=$cur, $("$cur/bin/java" -version 2>&1 | head -1))"; fi
  echo "error: no AGP-compatible JDK 17-23 found.$cur_ver" >&2
  echo "Android Gradle/jlink transforms in this project are unreliable with very new JDKs (e.g. 26)." >&2
  echo "Install a compatible JDK, e.g.:" >&2
  echo "  brew install openjdk@21" >&2
  echo "then retry." >&2
  exit 1
}
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
echo "Using JDK: $("$JAVA_HOME/bin/java" -version 2>&1 | head -1)"

# --- 2. Ensure the Android SDK location --------------------------------------
SDK_DIR="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
if [[ ! -d "$SDK_DIR" ]]; then
  echo "error: Android SDK not found at $SDK_DIR" >&2
  echo "Install it (brew install --cask android-commandlinetools + sdkmanager), then retry." >&2
  exit 1
fi
export ANDROID_HOME="$SDK_DIR"

# --- 3. Sync web assets and build ---------------------------------------------
if [[ ! -d "$ANDROID_DIR" ]]; then
  echo "error: Android project not found at $ANDROID_DIR" >&2
  echo "Run: npx cap add android  (or npm run android:add)" >&2
  exit 1
fi

# Reconcile local.properties: write when missing, rewrite when stale.
if [[ -f "$ANDROID_DIR/local.properties" ]] \
   && grep -q "^sdk.dir=$SDK_DIR$" "$ANDROID_DIR/local.properties"; then
  echo "local.properties ok (sdk.dir=$SDK_DIR)"
else
  echo "sdk.dir=$SDK_DIR" > "$ANDROID_DIR/local.properties"
  echo "wrote local.properties -> sdk.dir=$SDK_DIR"
fi
(cd "$ROOT_DIR" && npx cap sync android)
TASK="${1:-assembleDebug}"
echo "== Running ./gradlew $TASK =="
(cd "$ANDROID_DIR" && ./gradlew "$TASK")

# --- 4. Report ------------------------------------------------------------------
if [[ "$TASK" == "assembleDebug" || "$TASK" == "assemble" ]]; then
  APK="$ANDROID_DIR/app/build/outputs/apk/debug/app-debug.apk"
  if [[ -f "$APK" ]]; then
    echo
    echo "✅ APK ready: $APK ($(du -h "$APK" | cut -f1))"
  fi
fi
