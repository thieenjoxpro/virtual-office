#!/bin/sh
# Production entrypoint (Docker / Render): migrate, create the office / remove the old demo once, start the API
# (which also serves the built web app on the same port).
set -e
cd "$(dirname "$0")/../apps/api"
pnpm exec prisma migrate deploy
pnpm exec tsx prisma/seed.ts --boot
exec node dist/main.js
