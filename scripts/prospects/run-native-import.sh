#!/bin/sh
set -eu
mode=${1:-check}
case "$mode" in check|apply) ;; *) exit 2;; esac
image=$(docker inspect trayza-production-api-1 --format '{{.Config.Image}}')
docker run --rm --network trayza-production_private --memory 1500m --cpus 1 --security-opt no-new-privileges --cap-drop ALL \
 -e HALL_RESEARCH_IMPORT_MODE="$mode" \
 -v /etc/trayza/backend.env:/run/secrets/hall_env:ro \
 -v trayza-production_assets:/data/assets \
 -v /root/hall-restaurent/data/prospects-100/native-import:/onboarding:ro \
 -v /root/hall-restaurent/scripts/prospects/import-native-restaurants.cjs:/app/apps/backend/packages/api/.medusa/server/src/scripts/import-researched-restaurants.js:ro \
 --entrypoint node "$image" /app/infra/runtime.mjs exec ./src/scripts/import-researched-restaurants.js
