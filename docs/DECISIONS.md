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

## Phase 2

- **Extra `GET /api/rooms`** to support the "fallback to first room" rule when `VITE_ROOM_ID` is empty.
- **Snapshot also returns `recentEvents` (30, room-wide)** so the activity feed renders without extra requests. Per-member `recentEvents` = last 10 events across that member's sessions (not only the open one), so idle members still show history.
- **One open session per member.** Manual start closes any other open session (with a `manual_stop` event); ingest closes other sessions idle > 30 min.
- **`SessionsService.applyEvent`** is the single write path for events: creates the event + updates status/lastEventAt/endedAt in one transaction, then broadcasts. Used by manual endpoints and ingest.
- **Events are paginated newest-first** with cursor = event id (`nextCursor`), page size `limit` (default 50, max 200).
- **`PostToolUse` summary gets a trailing "✓"** so the timeline distinguishes start/finish of a tool call.
- **Seed is destructive** (wipes all tables) — dev only. Members use generic placeholder names.
- **Desk layout**: 2×2 desk grid per zone; whiteboard position derived in `@vo/shared` (`whiteboardTile`) rather than stored, so it stays consistent everywhere.
