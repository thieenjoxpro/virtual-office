# Decisions

Each entry: what was decided and why (1–3 lines).

## Phase 1

- **NestJS 11 (not 12).** Nest 12 ships ESM-only; Nest 11 is CommonJS, mature and satisfies "10+". Avoids ESM/decorator-metadata friction with Prisma + nest CLI.
- **TypeScript 5.9 (not 7).** TS 7 (native port) is not yet supported by typescript-eslint / nest CLI.
- **Prisma 6 (not 7).** Prisma 7 requires driver adapters + `prisma.config.ts`; v6 keeps the classic `schema.prisma` + `env("DATABASE_URL")` workflow.
- **`@vo/shared` built with tsup to dual CJS + ESM.** The API (CJS) and web (Vite/ESM) both consume it; turbo `dependsOn: ["^build"]` builds it before dev/typecheck/lint/test.
- **Single root `.env`.** API loads it via `dotenv` from `src/env.ts` (validated with zod), Prisma CLI via `dotenv-cli`, Vite via `envDir: '../../'`.
- **ESLint 10 flat config at the repo root**, non type-aware `typescript-eslint` recommended rules (fast) + `no-explicit-any: error`, Prettier for formatting.
- **JSON body limit 32KB is global** (`useBodyParser('json', { limit: '32kb' })`) — no endpoint needs bigger bodies.
