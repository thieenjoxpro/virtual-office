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

## Phase 3

- **Ingest returns 202** `{ sessionId, status }`; the hook ignores the response anyway.
- **Hook config precedence: `~/.virtual-office.json` overrides env** (as specified); `OFFICE_CONFIG` can point to another file.
- **Hook also strips `raw`**: `tool_input`/`tool_response` removed, primitives only, strings ≤500 chars. The API re-sanitizes both (`sanitizeToolInput`, `sanitizeRaw`) — never trust the client.
- **Hook hard deadline 3s** (failsafe `process.exit(0)`) on top of the 1.5s fetch abort and 1s stdin read cap.
- **Ended session receiving new events is reopened** (Claude Code `--resume` reuses `session_id`).
- **Concurrent first events race** on the `(source, externalId)` unique key → catch P2002 and re-read.
- **Throttler applied only to the ingest controller** (600 req/min per IP); other endpoints are UI-driven.
- **`member:status` carries the full `session` (or `null` when it closed)** so clients can update without refetching.
- **DB-backed e2e test is a separate script** (`test:e2e`) so `pnpm test` stays hermetic.

## Phase 4

- **Idle job skips MANUAL sessions.** They have no event stream (BA/Finance/Design click Start/Stop), so "10 min without events" would wrongly turn every manual worker IDLE.
- **Workstation layout:** desk = 2×1 tiles at `deskX/deskY` (solid), NPC sits on a chair one tile below, facing the desk; name plate above the monitor. The interaction point is the NPC itself, reachable from below/sides.
- **Phaser only reads the store** through `useOfficeStore.subscribe` and pushes intents through `gameBus`; React opens panels from bus events. Player position is written to the store at ≤10 Hz for the minimap.
- **Keyboard keys are registered with `enableCapture=false`** and input is ignored while a panel/dashboard is open, so typing in React inputs never moves the player or triggers `E`.
- **Unit filter** = zone highlight + dim other units' workstations (done in the scene, from `unitFilter` in the store).
- **`window.__office` (store handle) is exposed in dev builds only**, for debugging and scripted UI checks.
- **"ting" sound is synthesized with WebAudio** (no asset); it fires when a member transitions into WAITING_INPUT and sound is on.

## Phase 5

- **Mutations update the store from the HTTP response immediately** (`lib/actions.ts`); the socket echo is idempotent, so the acting tab feels instant and other tabs update via realtime.
- **Task drag is optimistic** and rolls back on API error.
- **Start is offered for any member without an open session** (mainly non-DEV units); **Stop only for MANUAL sessions** — Claude Code sessions are owned by the hook lifecycle.
- **Member timeline** shows the open session, or the most recent session when the member is offline; it is paginated via `GET /sessions/:id?cursor=` and merged with live `session:event`s.
- **Feed / timeline strings are Vietnamese UI copy**; status names stay English enums (with "WORKING" for non-DEV units).

## Phase 6

- **Tab toggles office ⇄ dashboard** unless focus is in a form field or a panel is open (then Tab keeps normal focus navigation). Inside the dashboard, navigation uses a roving tabindex with arrows, so Tab is free to mean "back to office".
- **Opening a member from the dashboard remembers it** (`panelFromDashboard`): Esc returns to the dashboard instead of the game.
- **Stale-while-reconnecting:** on socket loss the UI keeps the last data and shows a banner; on reconnect it re-joins and refetches the snapshot instead of replaying missed events.
- **`pnpm db:up` uses `docker compose up -d --wait`** so `db:migrate` right after never races Postgres startup; **`pnpm db:seed` builds `@vo/shared` first** (seed imports it), so it works on a fresh clone.
- **Vite chunk warning limit raised to 1.6 MB** — Phaser is a single ~1.2 MB library; splitting it brings nothing.

## Deploy (Render)

- **One Docker web service serves API + web** (`apps/web/dist` via `useStaticAssets` + SPA fallback for non-`/api` GETs): one URL, no CORS, Socket.IO on the same origin. The production web build uses `window.location.origin` when `VITE_API_URL` is unset.
- **`PORT` (platform-injected) overrides `API_PORT`.**
- **Boot = `migrate deploy` → `seed --if-empty` → start.** The seed is destructive in dev, so production only seeds an empty database and never wipes data on redeploy/restart.
- **Single-stage image with devDependencies kept** (needed for `tsx` seed and `prisma` CLI at boot); simplicity over image size for the MVP.
- **`INGEST_TOKEN` generated by Render** (`generateValue`); the API warns at boot if it is still `change-me` in production.

## Parallel sessions (Orca IDE / worktrees)

- **A member can have several open sessions.** `MemberDto.openSessions` (sorted) + `activeSession` (= the most urgent): WAITING_INPUT > BLOCKED > TESTING > CODING > THINKING > IDLE, ties → latest activity (`arrangeOpenSessions` in `@vo/shared`, used by API and web).
- **Auto-close only targets other CLAUDE_CODE sessions idle > 30 min; WAITING_INPUT sessions are kept 12 h** and the idle job no longer turns WAITING_INPUT into IDLE — with parallel agents, "waiting for you" must stay visible.
- **UI:** desk label shows `×N`; MemberPanel has one tab per open session named after its `cwd` (worktree); dashboard shows `×N session` and the duration since the first open session started.
- **One member per machine by default**; per-agent identities remain possible via `OFFICE_CONFIG` pointing to another config file.

## Hook installer

- **`packages/hook/scripts/install.mjs` edits `~/.claude/settings.json` programmatically** instead of asking people to hand-merge JSON: our entries are appended to the existing matcher group, identified by the `office-hook.mjs` marker, so re-runs replace (never duplicate) and other tools' hooks (Orca…) are untouched. One backup of the original (`.before-virtual-office`), writes are skipped when nothing changes, invalid JSON aborts without writing.
- **Installer tests the real path end-to-end** (health with up to 90 s wake-up for free hosting, then a SessionStart/SessionEnd ingest) and maps 401/404 to actionable messages.
- **Hook command uses plain `node` + forward slashes** (works in cmd, PowerShell and Git Bash); `--node` overrides when Node is not on Claude Code's PATH.
