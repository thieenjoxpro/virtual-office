# Single image: builds shared + api + web; the API serves the web app on one port.
FROM node:22-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
RUN corepack enable

WORKDIR /app
ENV CI=true \
    TURBO_TELEMETRY_DISABLED=1

# Install deps first (better layer caching).
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
COPY packages/hook/package.json packages/hook/
RUN pnpm install --frozen-lockfile

COPY . .
# No VITE_API_URL → the web app calls its own origin.
RUN pnpm build

ENV NODE_ENV=production \
    PORT=3001
EXPOSE 3001
CMD ["sh", "scripts/start-prod.sh"]
