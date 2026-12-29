#!/usr/bin/env bash
# Runs the player tests against a real Jellyfin server in Docker, with the plugin from a zip file.
#   tests/run-in-jellyfin.sh dist/ScreenFit_1.2.3.0.zip
#   JELLYFIN_IMAGE=jellyfin/jellyfin:12.4 tests/run-in-jellyfin.sh ...
set -euo pipefail

zip=$(realpath "$1")
image=${JELLYFIN_IMAGE:-jellyfin/jellyfin:latest}
port=${PORT:-18096}
name=screenfit-test-$$
config=$(mktemp -d)
url=http://127.0.0.1:$port
cd "$(dirname "$0")/.."

cleanup() {
    status=$?
    if [ "$status" -ne 0 ]; then
        echo "--- Jellyfin log ---"
        docker logs "$name" 2>&1 | tail -n 100 || true
    fi
    docker rm -f -v "$name" >/dev/null 2>&1 || true
    rm -rf "$config"
}
trap cleanup EXIT

mkdir -p "$config/plugins/ScreenFit"
unzip -q "$zip" -d "$config/plugins/ScreenFit"
chmod -R a+rX "$config"

docker create --name "$name" -p "127.0.0.1:$port:8096" "$image" >/dev/null
docker cp "$config/." "$name:/config"
docker start "$name" >/dev/null

echo "Waiting for $image to start with the plugin"
for _ in $(seq 90); do
    if curl -sf "$url/web/index.html" | grep -q ScreenFit/ClientScript; then
        curl -sf "$url/System/Info/Public" || true
        echo
        JELLYFIN_URL=$url npm run test:player
        exit
    fi
    sleep 2
done
echo "Jellyfin did not serve the plugin within 3 minutes"
exit 1
