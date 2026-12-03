#!/bin/sh
# Production entrypoint (Docker / Render): migrate, seed once if the DB is empty, start the API
# (which also serves the built web app on the same port).
set -e
cd "$(dirname "$0")/../apps/api"
pnpm exec prisma migrate deploy
pnpm exec tsx prisma/seed.ts --if-empty
exec node dist/main.js
