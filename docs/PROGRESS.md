# Progress

## Phase 1 — Init ✅

- [x] pnpm workspaces + Turborepo, shared tsconfig, ESLint/Prettier
- [x] docker-compose Postgres 16, `.env.example`
- [x] NestJS skeleton, `GET /api/health` → 200
- [x] Vite + React + Tailwind skeleton ("Hello Office")
- [x] `pnpm typecheck && pnpm lint && pnpm test` pass

## Phase 2 — Data & API

- [ ] Prisma schema + migration + seed
- [ ] `packages/shared`: enums, zod, `deriveStatus`, `summarizeEvent` + tests
- [ ] REST endpoints

## Phase 3 — Ingest + Realtime + Hook

- [ ] `/ingest/claude-code`, Socket.IO gateway, idle job
- [ ] `packages/hook`, `docs/HOOKS_SETUP.md`, `pnpm hook:test`

## Phase 4 — Game scene

- [ ] Phaser scene, zones, desks, NPC per status, player + camera, collisions, `E` interaction

## Phase 5 — HUD & Panels

- [ ] Top bar, activity feed, minimap, MemberPanel, UnitBoardPanel (dnd), manual start/stop

## Phase 6 — Dashboard 2D & polish

- [ ] Dashboard (`Tab`), reconnect, empty/loading/error states, README
