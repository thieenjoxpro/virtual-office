#!/usr/bin/env node
/**
 * Installs the Virtual Office hook for Claude Code on THIS machine (no dependencies, Node 20+).
 * Idempotent: safe to re-run (e.g. after Orca or another tool rewrote settings.json).
 *
 *   node packages/hook/scripts/install.mjs --api-url https://x.onrender.com --token <INGEST_TOKEN> --member an-laptop
 *   node packages/hook/scripts/install.mjs --check        # verify only (exit 1 if something is missing)
 *   node packages/hook/scripts/install.mjs --uninstall    # remove our hooks (keeps other tools' hooks)
 *
 * Options: --settings <file> (default ~/.claude/settings.json), --config <file> (default ~/.virtual-office.json),
 *          --node <cmd> (default "node"), --dry-run, --skip-test, --purge (with --uninstall: delete config file).
 * Token may also come from env OFFICE_TOKEN; api url / member from OFFICE_API_URL / OFFICE_MEMBER_KEY,
 * or from an existing config file.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HOOK_MARKER = 'office-hook.mjs';
/** [event, matcher] — tool events use matcher "*". */
export const OFFICE_EVENTS = [
  ['SessionStart', null],
  ['PreToolUse', '*'],
  ['PostToolUse', '*'],
  ['Notification', null],
  ['Stop', null],
  ['SessionEnd', null],
];

const isOurs = (h) => !!h && typeof h.command === 'string' && h.command.includes(HOOK_MARKER);
const quote = (p) => (/\s/.test(p) ? `"${p}"` : p);

/** Builds the command Claude Code runs (forward slashes work in cmd, PowerShell and Git Bash). */
export function hookCommand(hookPath, event, node = 'node') {
  return `${quote(node)} ${quote(hookPath.replace(/\\/g, '/'))} ${event}`;
}

/** Returns a copy of settings without any Virtual Office hook (other hooks untouched). */
export function removeOfficeHooks(settings) {
  const out = structuredClone(settings ?? {});
  if (!out.hooks || typeof out.hooks !== 'object') return out;
  for (const [event, groups] of Object.entries(out.hooks)) {
    if (!Array.isArray(groups)) continue;
    const kept = groups
      .map((g) => (Array.isArray(g?.hooks) ? { ...g, hooks: g.hooks.filter((h) => !isOurs(h)) } : g))
      .filter((g) => !Array.isArray(g?.hooks) || g.hooks.length > 0);
    if (kept.length) out.hooks[event] = kept;
    else delete out.hooks[event];
  }
  if (Object.keys(out.hooks).length === 0) delete out.hooks;
  return out;
}

/** Adds our hooks next to existing ones (same matcher group when present). Removes stale copies first. */
export function addOfficeHooks(settings, hookPath, node = 'node') {
  const out = removeOfficeHooks(settings);
  out.hooks ??= {};
  for (const [event, matcher] of OFFICE_EVENTS) {
    const groups = (out.hooks[event] ??= []);
    const entry = { type: 'command', command: hookCommand(hookPath, event, node), timeout: 5 };
    const group = groups.find((g) => Array.isArray(g?.hooks) && (g.matcher ?? null) === matcher);
    if (group) group.hooks.push(entry);
    else groups.push({ ...(matcher ? { matcher } : {}), hooks: [entry] });
  }
  return out;
}

/** Lists events missing our hook. */
export function missingOfficeEvents(settings) {
  return OFFICE_EVENTS.filter(
    ([event]) => !(settings?.hooks?.[event] ?? []).some((g) => (g?.hooks ?? []).some(isOurs)),
  ).map(([e]) => e);
}

/** Keeps ONE backup: the settings as they were before Virtual Office first touched them. */
function backupOnce(file) {
  const bak = `${file}.before-virtual-office`;
  if (existsSync(file) && !existsSync(bak)) {
    copyFileSync(file, bak);
    log(`  backup   : ${bak}`);
  }
}

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

function parseArgs(argv) {
  const flags = new Set(['--check', '--uninstall', '--dry-run', '--skip-test', '--purge', '--help']);
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) continue;
    if (flags.has(a)) out[a.slice(2)] = true;
    else out[a.slice(2)] = argv[++i];
  }
  return out;
}

const log = (s = '') => process.stdout.write(`${s}\n`);
const fail = (s) => {
  process.stderr.write(`✗ ${s}\n`);
  process.exit(1);
};

async function fetchWithTimeout(url, init, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

/** Waits for /api/health (free hosting tiers may need up to ~60s to wake up). */
async function waitForApi(apiUrl, totalMs = 90_000) {
  const until = Date.now() + totalMs;
  let attempt = 0;
  while (Date.now() < until) {
    attempt++;
    try {
      const r = await fetchWithTimeout(`${apiUrl}/api/health`, {}, 20_000);
      if (r.ok) return true;
    } catch {
      /* sleeping / unreachable — retry */
    }
    if (attempt === 1) log('  … API chưa phản hồi, đang chờ (server Free có thể đang ngủ, tối đa ~90s)');
    await new Promise((r) => setTimeout(r, 5000));
  }
  return false;
}

async function testIngest(cfg) {
  const sessionId = `install-check-${Date.now()}`;
  const send = (hookEvent) =>
    fetchWithTimeout(
      `${cfg.apiUrl}/api/ingest/claude-code`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
        body: JSON.stringify({ memberKey: cfg.memberKey, hookEvent, sessionId, cwd: 'install-check' }),
      },
      20_000,
    );
  const r = await send('SessionStart');
  if (r.status === 401) return 'Token sai (401) — kiểm tra INGEST_TOKEN trên server.';
  if (r.status === 404)
    return `memberKey "${cfg.memberKey}" không tồn tại (404) — xem bảng hookKey trong log seed.`;
  if (r.status !== 202) return `API trả về HTTP ${r.status}.`;
  await send('SessionEnd');
  return null;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('*/')[0]);
    return;
  }
  const hookPath = resolve(dirname(fileURLToPath(import.meta.url)), '..', HOOK_MARKER).replace(/\\/g, '/');
  const settingsFile = resolve(args.settings ?? join(homedir(), '.claude', 'settings.json'));
  const configFile = resolve(args.config ?? join(homedir(), '.virtual-office.json'));
  const node = args.node ?? 'node';

  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) fail(`Cần Node 20+ (đang là ${process.versions.node}).`);
  if (!existsSync(hookPath)) fail(`Không thấy ${hookPath}`);

  let settings = {};
  if (existsSync(settingsFile)) {
    try {
      settings = readJson(settingsFile);
    } catch (e) {
      fail(`${settingsFile} không phải JSON hợp lệ (${e.message}). Sửa file rồi chạy lại — không ghi đè.`);
    }
  }
  let existingCfg = {};
  if (existsSync(configFile)) {
    try {
      existingCfg = readJson(configFile);
    } catch {
      existingCfg = {};
    }
  }

  // --check: report only.
  if (args.check) {
    const missing = missingOfficeEvents(settings);
    const cfgOk = existingCfg.apiUrl && existingCfg.token && existingCfg.memberKey;
    log(
      `settings : ${settingsFile} → ${missing.length ? `THIẾU hook: ${missing.join(', ')}` : 'đủ 6 hook ✓'}`,
    );
    log(
      `config   : ${configFile} → ${cfgOk ? `✓ (${existingCfg.apiUrl}, member ${existingCfg.memberKey})` : 'THIẾU / chưa đủ apiUrl, token, memberKey'}`,
    );
    process.exit(missing.length || !cfgOk ? 1 : 0);
  }

  // --uninstall
  if (args.uninstall) {
    const next = removeOfficeHooks(settings);
    if (!args['dry-run']) {
      if (existsSync(settingsFile)) {
        backupOnce(settingsFile);
        writeFileSync(settingsFile, `${JSON.stringify(next, null, 2)}\n`);
      }
      if (args.purge && existsSync(configFile)) rmSync(configFile);
    }
    log(
      `✓ Đã gỡ hook Virtual Office khỏi ${settingsFile}${args.purge ? ` và xoá ${configFile}` : ''}. Hook khác giữ nguyên.`,
    );
    log('  Khởi động lại Claude Code để áp dụng.');
    return;
  }

  // install
  const cfg = {
    apiUrl: (args['api-url'] ?? process.env.OFFICE_API_URL ?? existingCfg.apiUrl ?? '').replace(/\/+$/, ''),
    token: args.token ?? process.env.OFFICE_TOKEN ?? existingCfg.token ?? '',
    memberKey: args.member ?? process.env.OFFICE_MEMBER_KEY ?? existingCfg.memberKey ?? '',
  };
  const missing = Object.entries(cfg)
    .filter(([, v]) => !v)
    .map(([k]) => ({ apiUrl: '--api-url', token: '--token', memberKey: '--member' })[k]);
  if (missing.length)
    fail(`Thiếu ${missing.join(', ')} (hoặc env OFFICE_API_URL / OFFICE_TOKEN / OFFICE_MEMBER_KEY).`);
  if (!/^https?:\/\//.test(cfg.apiUrl))
    fail(`--api-url phải bắt đầu bằng http(s):// (nhận "${cfg.apiUrl}").`);

  const next = addOfficeHooks(settings, hookPath, node);
  const others = Object.values(next.hooks)
    .flat()
    .flatMap((g) => g.hooks ?? [])
    .filter((h) => !isOurs(h)).length;

  log('Virtual Office — cài hook Claude Code');
  log(`  hook     : ${hookPath}`);
  log(`  settings : ${settingsFile}  (giữ nguyên ${others} hook của công cụ khác)`);
  log(`  config   : ${configFile}  (member ${cfg.memberKey} → ${cfg.apiUrl})`);

  if (args['dry-run']) {
    log('\n--dry-run: settings.json sẽ thành:\n');
    log(JSON.stringify(next, null, 2));
    return;
  }

  mkdirSync(dirname(settingsFile), { recursive: true });
  const nextText = `${JSON.stringify(next, null, 2)}\n`;
  const currentText = existsSync(settingsFile) ? readFileSync(settingsFile, 'utf8') : null;
  if (currentText === nextText) {
    log('  settings : đã đúng, không cần ghi lại');
  } else {
    backupOnce(settingsFile);
    writeFileSync(settingsFile, nextText); // UTF-8, no BOM
    log('✓ Đã ghi settings.json.');
  }
  writeFileSync(configFile, `${JSON.stringify(cfg, null, 2)}\n`);
  log('✓ Đã ghi file cấu hình.');

  if (args['skip-test']) return log('  (bỏ qua kiểm tra kết nối)');
  log(`… Kiểm tra ${cfg.apiUrl}`);
  if (!(await waitForApi(cfg.apiUrl))) {
    log('⚠ Không gọi được /api/health. Hook đã cài; kiểm tra URL / mạng rồi chạy lại với --check.');
    process.exitCode = 2;
    return;
  }
  const problem = await testIngest(cfg);
  if (problem) {
    log(`⚠ ${problem}`);
    process.exitCode = 2;
    return;
  }
  log('✓ Kết nối OK: server nhận event với token + memberKey này.');
  log(
    '\nTiếp theo: khởi động lại Claude Code (và các session trong Orca), gõ /hooks để thấy office-hook.mjs.',
  );
}

const isMain = !!process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url));
if (isMain) main().catch((e) => fail(e?.message ?? String(e)));
