#!/usr/bin/env bash
# Builds backend/target/hotel-management.jar (Spring Boot fat jar).
# Usage: scripts/build-backend.sh [--skip-tests]
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT/backend"
ARGS=(-q -DskipTests=false)
for a in "$@"; do
  if [ "$a" = "--skip-tests" ]; then ARGS=(-q -DskipTests=true); fi
done
if [ -x ./mvnw ]; then
  ./mvnw "${ARGS[@]}" package
else
  mvn "${ARGS[@]}" package
fi
echo "Built: $ROOT/backend/target/hotel-management.jar"
