# Virtual Office

A 2D top-down "virtual office" that shows, in realtime, what every member of each department is working on:

- **Room** = one office, split into **Units** (departments: `DEV`, `BA`, `DESIGN`, … — data-driven, not hardcoded). The floor plan is computed from the members (`computeLayout` in `packages/shared`) and grows with the team.
- Each **Member** (human or AI agent) has a desk; the character at the desk shows the status of their current **Session** (coding, thinking, testing, waiting for input, idle…).
- Sessions are captured automatically from **Claude Code hooks**. **Each git worktree gets its own DEV desk**: the first free named developer, or a new desk (name from a pool) when everyone is busy. Worktrees can be moved to another desk from the member panel. Non-coding units start/stop sessions manually in the UI.
- Procedural pixel art (no external assets): characters, desks, plants, lobby — see `apps/web/src/game/art`.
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
pnpm db:seed      # wipe + create the office (departments + staff); prints hookKeys
```

```bash
pnpm dev          # API on :3001, web on :5173
```

Open <http://localhost:5173>. In another terminal, simulate a Claude Code session and watch a DEV desk react:

```bash
pnpm hook:test
```

No Docker? Point `DATABASE_URL` in `.env` at any PostgreSQL 16 database (the user needs `CREATEDB` for `prisma migrate dev`'s shadow database).

### Connect real Claude Code sessions

One command per machine (keeps other tools' hooks such as Orca, idempotent, tests the connection):

```bash
node packages/hook/scripts/install.mjs --api-url <URL> --token <INGEST_TOKEN> --member <machine-name>
```

Let an agent do it: [docs/AGENT_SETUP.md](docs/AGENT_SETUP.md). Manual details:
See **[docs/HOOKS_SETUP.md](docs/HOOKS_SETUP.md)** — copy-paste `settings.json` snippets for macOS/Linux/Windows. In short: set `OFFICE_API_URL`, `OFFICE_TOKEN` (= `INGEST_TOKEN`) and `OFFICE_MEMBER_KEY` (a name for the machine — worktrees get desks automatically; use a staff `hookKey` to pin the machine to that desk), and register `packages/hook/office-hook.mjs` for `SessionStart`, `PreToolUse`, `PostToolUse`, `Notification`, `Stop`, `SessionEnd`.

## Deploy on Render (one URL)

The repo ships a Render Blueprint (`render.yaml`) + `Dockerfile`. In production the API also serves the built web app, so the whole office lives on a single URL.

1. Render dashboard → **New → Blueprint** → connect GitHub → pick this repo → **Apply**.
2. Render creates `virtual-office-db` (Postgres 16, free) and the `virtual-office` web service (Docker, free), with `DATABASE_URL` wired and a random `INGEST_TOKEN`.
3. On every boot `scripts/start-prod.sh` runs `prisma migrate deploy`, `seed.ts --boot` (creates missing departments / staff; removes the old 13-member demo office once if it is still there; never touches real activity), then starts the server.
4. Open `https://<service>.onrender.com`. For hooks use `OFFICE_API_URL=https://<service>.onrender.com` and `OFFICE_TOKEN` = the `INGEST_TOKEN` shown in the service's **Environment** tab. Staff `hookKey`s are printed in the deploy log.

Notes: the free web service sleeps after ~15 min without traffic (first request then takes ~30–60 s); free Postgres instances expire after a limited time (see Render's current free-tier terms). There is no login — anyone with the URL can view and edit tasks/sessions.

## Scripts

| Command                              | What it does                                                                                                                |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`                           | API (Nest, watch) + web (Vite) in parallel; builds `@vo/shared` first                                                       |
| `pnpm db:up` / `db:down`             | Start / stop Postgres (docker compose)                                                                                      |
| `pnpm db:migrate`                    | `prisma migrate dev`                                                                                                        |
| `pnpm db:seed`                       | Wipe + create the office: departments and staff from `DEPARTMENTS` in `seed.ts` (prints `hookKey`s)                         |
| `pnpm db:reset`                      | Drop everything, re-migrate, re-seed                                                                                        |
| `pnpm hook:test`                     | Pipe a fake Claude Code session through the real hook and verify it via the API (`-- --member van-thien --delay 500 --end`) |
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
Browser: GET /rooms/:id/snapshot ─▶ Zustand store ◀─ socket events      (member:status, session:event, task:updated, office:changed → refetch)
                                        │  subscribe
                         ┌──────────────┴──────────────┐
                   Phaser OfficeScene              React HUD / panels / dashboard
                         └──── gameBus (interact:member / interact:board) ───▶ store.openPanel
```

- **Events are append-only.** Every status change goes through `SessionsService.applyEvent` (event insert + session update in one transaction, then broadcast).
- **Status machine** lives in `packages/shared/src/status.ts` (`deriveStatus`, fully unit-tested).
- **Background job** (every 60s): Claude Code sessions with no event for 10 min → `IDLE`. A new event closes the member's other sessions idle for 30+ min.
- **The store is the single source of truth** on the client. Phaser never fetches; it subscribes to the store and reports user intent through `gameBus`. On socket (re)connect the client re-joins and refetches the snapshot.
- Main API endpoints (prefix `/api`): `GET /rooms`, `GET /rooms/:id/snapshot`, `GET /sessions/:id?cursor=`, `POST /sessions/manual/start`, `POST /sessions/:id/stop`, `PATCH /sessions/:id`, `POST /tasks`, `PATCH /tasks/:id`, `PATCH /bindings/:id` (move a worktree to another desk), `GET /units/:id/tasks`, `POST /ingest/claude-code`, `GET /health`.

Design decisions and their reasons: [docs/DECISIONS.md](docs/DECISIONS.md).

## Departments, staff and worktree desks

- **Departments and named staff** live in `DEPARTMENTS` (`apps/api/prisma/seed.ts`): code, name, color and `staff` (name + title). Add a person or a department there; production picks it up on the next deploy (`--boot` only adds what is missing). `hookKey` = slug of the name (`Văn Thiện` → `van-thien`).
- **Desks are laid out automatically** (`computeLayout`): zones packed in rows, desks in a grid, a lobby below. No coordinates to maintain.
- **Worktree → desk** (`WorkspacesService.resolveDesk`): a hook whose `memberKey` equals a staff `hookKey` always lands on that desk; otherwise the session's worktree (repo name + folder, sent by the hook; Orca paths as fallback) is bound to the first DEV desk with no activity in 3 days, or to a new desk named from `AUTO_NAME_POOL`. Desks created this way are hidden after 7 quiet days. Move a worktree from the member panel (**E** → _Worktree của bàn này_ → _Chuyển sang…_).

## Look and feel

- **`apps/web/src/lib/statusVisuals.ts` → `STATUS_VISUALS`**: one entry per status (screen color, blink, seated/empty chair, bubble icon, glow, typing). React badges use the same map.
- **`apps/web/src/game/art/`**: procedural pixel art painted at boot — `characters.ts` (people seen from behind at their desk, the walking player; looks derived from `avatarKey`), `furniture.ts` (floors, walls, desk set, plants, lobby furniture). 1 art pixel = 2 world px, camera zoom 1.5 → crisp 3-px pixels.
- **`entities/MemberNpc.ts` → `applyVisual()`** is the only code that maps a status onto game objects; `systems/ZoneRenderer.ts` builds the static office.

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
