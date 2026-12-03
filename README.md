# Virtual Office

A 2D top-down "virtual office" that shows, in realtime, what every member of each department is working on:

- **Room** = one office, split into **Units** (departments: `DEV`, `BA`, `FINANCE`, `DESIGN`, … — data-driven, not hardcoded).
- Each **Member** (human or AI agent) has a desk; the character at the desk shows the status of their current **Session** (coding, thinking, testing, waiting for input, idle…).
- Sessions of developers / AI agents are captured automatically from **Claude Code hooks**. Non-coding units start/stop sessions manually in the UI.
- Walk around with **WASD / arrows**, press **E** near a person (session details) or a whiteboard (unit kanban). Press **Tab** for a keyboard-friendly **Dashboard**.

## Setup in 5 minutes

Requirements: **Node 20+**, **pnpm 10** (`corepack enable`), **Docker** (or any PostgreSQL 16 you can reach).

```bash
pnpm install
```

```bash
cp .env.example .env
```

```bash
pnpm db:up        # Postgres 16 in Docker (waits until healthy)
```

```bash
pnpm db:migrate   # apply Prisma migrations
```

```bash
pnpm db:seed      # demo office; prints every member's hookKey
```

```bash
pnpm dev          # API on :3001, web on :5173
```

Open <http://localhost:5173>. In another terminal, simulate a Claude Code session and watch "Agent Alpha" react:

```bash
pnpm hook:test
```

No Docker? Point `DATABASE_URL` in `.env` at any PostgreSQL 16 database (the user needs `CREATEDB` for `prisma migrate dev`'s shadow database).

### Connect real Claude Code sessions

One command per machine (keeps other tools' hooks such as Orca, idempotent, tests the connection):

```bash
node packages/hook/scripts/install.mjs --api-url <URL> --token <INGEST_TOKEN> --member <hookKey>
```

Let an agent do it: [docs/AGENT_SETUP.md](docs/AGENT_SETUP.md). Manual details:
See **[docs/HOOKS_SETUP.md](docs/HOOKS_SETUP.md)** — copy-paste `settings.json` snippets for macOS/Linux/Windows. In short: set `OFFICE_API_URL`, `OFFICE_TOKEN` (= `INGEST_TOKEN`) and `OFFICE_MEMBER_KEY` (a member's `hookKey`), and register `packages/hook/office-hook.mjs` for `SessionStart`, `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SessionEnd`.

## Deploy on Render (one URL)

The repo ships a Render Blueprint (`render.yaml`) + `Dockerfile`. In production the API also serves the built web app, so the whole office lives on a single URL.

1. Render dashboard → **New → Blueprint** → connect GitHub → pick this repo → **Apply**.
2. Render creates `virtual-office-db` (Postgres 16, free) and the `virtual-office` web service (Docker, free), with `DATABASE_URL` wired and a random `INGEST_TOKEN`.
3. On every boot `scripts/start-prod.sh` runs `prisma migrate deploy`, seeds the demo office **only if the database is empty**, then starts the server.
4. Open `https://<service>.onrender.com`. For hooks use `OFFICE_API_URL=https://<service>.onrender.com` and `OFFICE_TOKEN` = the `INGEST_TOKEN` shown in the service's **Environment** tab. Member `hookKey`s are printed in the first deploy log.

Notes: the free web service sleeps after ~15 min without traffic (first request then takes ~30–60 s); free Postgres instances expire after a limited time (see Render's current free-tier terms). There is no login — anyone with the URL can view and edit tasks/sessions.

## Scripts

| Command                              | What it does                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                           | API (Nest, watch) + web (Vite) in parallel; builds `@vo/shared` first                                                       |
| `pnpm db:up` / `db:down`             | Start / stop Postgres (docker compose)                                                                                      |
| `pnpm db:migrate`                    | `prisma migrate dev`                                                                                                        |
| `pnpm db:seed`                       | Wipe + seed the demo office (prints `hookKey`s)                                                                             |
| `pnpm db:reset`                      | Drop everything, re-migrate, re-seed                                                                                        |
| `pnpm hook:test`                     | Pipe a fake Claude Code session through the real hook and verify it via the API (`-- --member an-laptop --delay 500 --end`) |
| `pnpm typecheck` / `lint` / `test`   | All packages (tests are hermetic, no DB)                                                                                    |
| `pnpm test:e2e`                      | API e2e against the real DB: ingest → Socket.IO broadcast                                                                   |
| `pnpm --filter @vo/api socket:watch` | Print realtime events of the room                                                                                           |

## Keyboard

| Key                 | Office                            | Dashboard                                    |
| ------------------- | --------------------------------- | -------------------------------------------- |
| WASD / arrows       | move                              | —                                            |
| E                   | open person / whiteboard near you | —                                            |
| Tab                 | open Dashboard                    | back to office                               |
| ↑ ↓ (j k), Home End | —                                 | select member                                |
| ← →                 | —                                 | cycle unit filter                            |
| Enter               | —                                 | open member panel (Esc returns to dashboard) |
| Esc                 | close panel                       | close dashboard                              |

## Architecture

```
virtual-office/
├─ apps/api        NestJS 11 · Prisma 6 · PostgreSQL · Socket.IO
├─ apps/web        React 18 · Vite · Phaser 3 · Zustand · Tailwind · dnd-kit
├─ packages/shared types, zod schemas, enums, deriveStatus / summarizeEvent (used by api AND web)
├─ packages/hook   office-hook.mjs — zero-dependency Claude Code hook
└─ docs/           DECISIONS.md · PROGRESS.md · HOOKS_SETUP.md
```

**Data flow**

```
Claude Code ──hook──▶ POST /api/ingest/claude-code ──▶ IngestService
                                   (Bearer token, zod, throttle, 32KB)   │ upsert Session, append Event,
UI Start/Stop/assign ──▶ REST ─────────────────────────▶ SessionsService.applyEvent ─┤ deriveStatus()
                                                                                    ▼
                                                  RealtimeService ──Socket.IO /office, room:<id>──▶ browsers
Browser: GET /rooms/:id/snapshot ─▶ Zustand store ◀─ socket events      (member:status, session:event, task:updated)
                                        │  subscribe
                         ┌──────────────┴──────────────┐
                   Phaser OfficeScene              React HUD / panels / dashboard
                         └──── gameBus (interact:member / interact:board) ───▶ store.openPanel
```

- **Events are append-only.** Every status change goes through `SessionsService.applyEvent` (event insert + session update in one transaction, then broadcast).
- **Status machine** lives in `packages/shared/src/status.ts` (`deriveStatus`, fully unit-tested).
- **Background job** (every 60s): Claude Code sessions with no event for 10 min → `IDLE`. A new event closes the member's other sessions idle for 30+ min.
- **The store is the single source of truth** on the client. Phaser never fetches; it subscribes to the store and reports user intent through `gameBus`. On socket (re)connect the client re-joins and refetches the snapshot.
- Main API endpoints (prefix `/api`): `GET /rooms`, `GET /rooms/:id/snapshot`, `GET /sessions/:id?cursor=`, `POST /sessions/manual/start`, `POST /sessions/:id/stop`, `PATCH /sessions/:id`, `POST /tasks`, `PATCH /tasks/:id`, `GET /units/:id/tasks`, `POST /ingest/claude-code`, `GET /health`.

Design decisions and their reasons: [docs/DECISIONS.md](docs/DECISIONS.md).

## Adding a new Unit

Units are plain rows — nothing in the code lists them.

1. Pick a free rectangle on the 40×28 tile map (`MAP_W`/`MAP_H` in `packages/shared/src/layout.ts`; row/column 0 and the last ones are walls). Zones must not overlap. To make room, enlarge the map constants and adjust existing zones.
2. Insert the unit and its members, e.g. by adding an entry to `UNITS` in `apps/api/prisma/seed.ts` (code, name, color, `zone: [x, y, w, h]`, members with unique `hookKey`) and re-running `pnpm db:seed`, or directly in SQL / Prisma Studio (`pnpm --filter @vo/api exec dotenv -e ../../.env -- prisma studio`):
   - `Unit`: `roomId`, `code` (unique per room), `name`, `color` (hex), `zoneX/zoneY/zoneW/zoneH`.
   - `Member`: `unitId`, `name`, `kind` (`HUMAN`/`AI_AGENT`), `deskX/deskY` (desk = 2×1 tiles; the chair is the tile below; keep the top-right 3×2 tiles of the zone free for the whiteboard), unique `hookKey`.
3. Reload the web app. The zone, name plate, whiteboard, filter chip, minimap and dashboard group appear automatically. Non-`DEV` units display `CODING` as **WORKING**.

## Replacing placeholders with real sprites

All looks are centralized:

- **`apps/web/src/lib/statusVisuals.ts` → `STATUS_VISUALS`**: one entry per status (monitor color, blink, seated/empty chair, icon, glow, typing). React badges use the same map.
- **`apps/web/src/game/entities/MemberNpc.ts` → `applyVisual()`** is the only code that turns a visual into game objects. To use sprites: load a spritesheet in `OfficeScene.preload()`, replace the `person` container's rectangles with a `Phaser.GameObjects.Sprite`, add e.g. `anim: 'typing'` fields to `STATUS_VISUALS`, and play them in `applyVisual()`.
- `Member.avatarKey` (`default`, `robot`, …) is already stored and sent to the client — use it to pick a character skin.
- Desks, whiteboards, floor and walls are drawn in `MemberNpc` and `systems/ZoneRenderer.ts`; swap the rectangles for images/tilemaps there. Tile size is `TILE_SIZE` (32px) in `packages/shared`.
- The player is `entities/Player.ts` (a circle with a facing dot).

## Security (MVP)

No user login. Only `/api/ingest/*` requires a token (`INGEST_TOKEN`, Bearer). CORS is restricted to `CORS_ORIGIN`, JSON bodies are capped at 32KB, ingest is rate-limited (600 req/min/IP). The hook never sends file contents (only `file_path`, a ≤200-char `command`, `pattern`, `description`), and the API re-sanitizes everything. **Change `INGEST_TOKEN`** before exposing the API beyond localhost.

## Roadmap (out of MVP scope)

- Login & permissions
- 3D / third-person view
- GitHub / Figma webhooks (`SessionSource.GITHUB` is reserved)
- Multiple rooms in the UI
- Session replay
- Per-unit statistics
- Real sprites & animations
