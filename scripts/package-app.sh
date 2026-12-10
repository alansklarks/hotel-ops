#!/usr/bin/env bash
# Packages the standalone desktop application with jpackage.
#
# Usage:
#   scripts/package-app.sh [app-image|deb|rpm|dmg|msi|exe]
#
# Defaults to app-image. Installer types (deb/rpm on Linux, dmg on macOS,
# exe/msi on Windows) must be run on the matching OS. JDK 21+ with
# jpackage is required (JAVA_HOME respected).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TYPE="${1:-app-image}"

bash "$ROOT/scripts/build-frontend.sh"
bash "$ROOT/scripts/build-backend.sh" --skip-tests

JPACKAGE="${JAVA_HOME:+$JAVA_HOME/bin/}jpackage"
if ! command -v "$JPACKAGE" >/dev/null 2>&1; then
  echo "jpackage not found (looked for $JPACKAGE). Install JDK 21+ and set JAVA_HOME." >&2
  exit 1
fi

rm -rf "$ROOT/dist-app"
mkdir -p "$ROOT/dist-app"

# Stage only the platform JavaFX jars on the module path (the classifier-less
# stub jars are automatic modules and break jlink).
FX_LIBS="$ROOT/backend/target/javafx-libs"
FX_STAGED="$ROOT/backend/target/javafx-libs-staged"
rm -rf "$FX_STAGED"
mkdir -p "$FX_STAGED"
case "$(uname -s)" in
  Linux*)  FX_SUFFIX="-linux.jar" ;;
  Darwin*) FX_SUFFIX="-mac.jar" ;;
  *)       FX_SUFFIX="-win.jar" ;;
esac
# shellcheck disable=SC2086
cp "$FX_LIBS"/*"$FX_SUFFIX" "$FX_STAGED"/ 2>/dev/null || cp "$FX_LIBS"/*.jar "$FX_STAGED"/
ls "$FX_STAGED"

ICON_ARGS=()
if [ -f "$ROOT/assets/hotel.png" ]; then
  ICON_ARGS=(--icon "$ROOT/assets/hotel.png")
fi

"$JPACKAGE" \
  --name HotelManagement \
  --app-version 1.0.0 \
  --vendor "Hotel Management" \
  --description "Hotel Management System — standalone desktop application" \
  --input "$ROOT/backend/target" \
  --dest "$ROOT/dist-app" \
  --type "$TYPE" \
  --main-jar hotel-management.jar \
  --main-class org.springframework.boot.loader.launch.JarLauncher \
  --module-path "$FX_STAGED" \
  --add-modules javafx.controls,javafx.web,java.desktop,java.naming,java.sql,java.management,java.xml,jdk.crypto.ec,java.security.jgss,java.security.sasl,java.rmi,java.instrument,java.prefs,java.sql.rowset,java.compiler,jdk.unsupported \
  --java-options "-Dhotel.desktop=true" \
  "${ICON_ARGS[@]}"

echo "Package ($TYPE) created in: $ROOT/dist-app"
