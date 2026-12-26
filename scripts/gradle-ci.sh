#!/usr/bin/env bash
# Compilation Android sur GitHub : si un dépôt de bibliothèques refuse un téléchargement (429, coupure), on attend puis on reprend,
# Gradle garde ce qui est déjà là. Toute autre erreur (code, tests, signature) s'arrête tout de suite.
set -uo pipefail
cd "$(dirname "$0")/../android"
log="$(mktemp)"
for wait in ${GRADLE_WAITS:-60 180 0}; do
  ./gradlew "$@" --no-daemon 2>&1 | tee "$log" && exit 0
  grep -qE "Could not (GET|HEAD) '|Received status code (429|5[0-9]{2})" "$log" && [ "$wait" != 0 ] || exit 1
  echo "::warning::Téléchargement refusé par un dépôt de bibliothèques : nouvel essai dans $wait s."
  sleep "$wait"
done
