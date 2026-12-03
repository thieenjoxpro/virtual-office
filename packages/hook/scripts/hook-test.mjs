#!/usr/bin/env node
/**
 * Simulates a Claude Code session by piping fake hook payloads into office-hook.mjs,
 * exactly like Claude Code would. No Claude Code needed.
 *
 *   pnpm hook:test                       # machine key hook-test (desk assigned per worktree), 1.5s between events
 *   pnpm hook:test -- --member van-thien --delay 500 --end
 *
 * Reads OFFICE_API_URL / OFFICE_TOKEN from env or the repo .env (VITE_API_URL / INGEST_TOKEN).
 * After sending, verifies through the REST API that the session exists with the expected events.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const HOOK = join(here, '..', 'office-hook.mjs');
const ROOT = join(here, '..', '..', '..');

function loadDotEnv() {
  const p = join(ROOT, '.env');
  if (!existsSync(p)) return {};
  const out = {};
  for (const line of readFileSync(p, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return fallback;
  const v = process.argv[i + 1];
  return v && !v.startsWith('--') ? v : true;
}

const dotenv = loadDotEnv();
const apiUrl = process.env.OFFICE_API_URL ?? dotenv.VITE_API_URL ?? 'http://localhost:3001';
const token = process.env.OFFICE_TOKEN ?? dotenv.INGEST_TOKEN ?? 'change-me';
const memberKey = String(arg('member', process.env.OFFICE_MEMBER_KEY ?? 'hook-test'));
const delay = Number(arg('delay', 1500));
const end = arg('end', false) === true;
const sessionId = `hook-test-${Date.now()}`;
const cwd = process.cwd();

const steps = [
  ['SessionStart', { source: 'startup' }],
  ['PreToolUse', { tool_name: 'Read', tool_input: { file_path: join(cwd, 'README.md') } }],
  ['PostToolUse', { tool_name: 'Read', tool_input: { file_path: join(cwd, 'README.md') } }],
  [
    'PreToolUse',
    {
      tool_name: 'Edit',
      tool_input: { file_path: join(cwd, 'src/app.ts'), old_string: 'SECRET CONTENT', new_string: 'x' },
    },
  ],
  [
    'PostToolUse',
    { tool_name: 'Edit', tool_input: { file_path: join(cwd, 'src/app.ts') }, tool_response: { big: 'blob' } },
  ],
  ['PreToolUse', { tool_name: 'Bash', tool_input: { command: 'pnpm test', description: 'Run tests' } }],
  ['PostToolUse', { tool_name: 'Bash', tool_input: { command: 'pnpm test' } }],
  ['Notification', { message: 'Claude needs your permission to use Bash' }],
  ['Stop', {}],
];
if (end) steps.push(['SessionEnd', { reason: 'exit' }]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log(`→ ${apiUrl}  member=${memberKey}  session=${sessionId}`);
const health = await fetch(`${apiUrl}/api/health`).catch(() => null);
if (!health?.ok) {
  console.error(`✗ API not reachable at ${apiUrl}/api/health — is "pnpm dev" running?`);
  process.exit(1);
}

for (const [i, [event, extra]] of steps.entries()) {
  const payload = {
    session_id: sessionId,
    cwd,
    hook_event_name: event,
    transcript_path: '/tmp/fake.jsonl',
    ...extra,
  };
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [HOOK, event], {
    input: JSON.stringify(payload),
    env: {
      ...process.env,
      OFFICE_API_URL: apiUrl,
      OFFICE_TOKEN: token,
      OFFICE_MEMBER_KEY: memberKey,
      OFFICE_CONFIG: '/nonexistent',
    },
    timeout: 5000,
  });
  const ms = Date.now() - t0;
  const quiet = r.stdout.length === 0 && r.stderr.length === 0;
  console.log(
    `  ${String(i + 1).padStart(2)}. ${event.padEnd(13)} ${extra.tool_name ?? ''}`.padEnd(34) +
      ` exit=${r.status} ${ms}ms${quiet ? '' : '  ✗ hook printed output!'}`,
  );
  if (r.status !== 0 || !quiet) process.exitCode = 1;
  if (i < steps.length - 1) await sleep(delay);
}

// Verify through the API: look for our externalId among the sessions of the newest room events.
const rooms = await (await fetch(`${apiUrl}/api/rooms`)).json();
let detail = null;
for (const room of rooms) {
  const snap = await (await fetch(`${apiUrl}/api/rooms/${room.id}/snapshot`)).json();
  for (const sid of new Set(snap.recentEvents.map((e) => e.sessionId))) {
    const d = await (await fetch(`${apiUrl}/api/sessions/${sid}?limit=200`)).json();
    if (d.session?.externalId === sessionId) detail = d;
  }
}
if (!detail) {
  console.error(`✗ Session ${sessionId} not found. Check OFFICE_TOKEN / INGEST_TOKEN (and the API logs).`);
  process.exit(1);
}
const sid = detail.session.id;
const leaked = JSON.stringify(detail).includes('SECRET CONTENT');
console.log(`✓ session ${sid}: status=${detail.session.status}, ${detail.events.length} events stored`);
for (const e of [...detail.events].reverse()) console.log(`    · ${e.type.padEnd(13)} ${e.summary}`);
if (detail.events.length !== steps.length) {
  console.error(`✗ expected ${steps.length} events`);
  process.exitCode = 1;
}
if (leaked) {
  console.error('✗ tool_input content leaked into stored payload');
  process.exitCode = 1;
}
