#!/bin/sh
set -eu
export HOME=/tmp/home
export XDG_CACHE_HOME=/tmp/cache
export STUDIO_PNPM_STORE=/tmp/store
export STUDIO_PNPM_CLI=/usr/local/lib/node_modules/pnpm/bin/pnpm.mjs
mkdir -p "$HOME"
cp -R /opt/store "$STUDIO_PNPM_STORE"
cp -R /opt/prepared-cache "$XDG_CACHE_HOME"
git clone --quiet --branch main /input.bundle /tmp/fresh
cd /tmp/fresh
result=0
node scripts/verify.mjs 0A || result=$?
cp .phase-output/gate-0a.json /output/linux.json
if [ "$result" -ne 0 ]; then exit "$result"; fi
node scripts/check-gate-failure.mjs
cp .phase-output/fault-control.json /output/linux-fault.json
