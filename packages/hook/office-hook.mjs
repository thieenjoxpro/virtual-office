#!/usr/bin/env node
/**
 * Virtual Office — Claude Code hook.
 *
 * Usage (from ~/.claude/settings.json):  node /abs/path/office-hook.mjs <HookEventName>
 *
 * Reads the hook JSON from stdin and forwards a trimmed version to
 * `${OFFICE_API_URL}/api/ingest/claude-code`. Guarantees:
 *   - never writes to stdout/stderr, always exits 0;
 *   - never waits more than ~1.5s on the network (AbortController), with a hard failsafe;
 *   - never sends file contents: tool_input is reduced to file_path / command / pattern / description;
 *   - sends the repo name / worktree folder / branch (git, once per session), never the remote URL.
 *
 * Config: env OFFICE_API_URL, OFFICE_TOKEN, OFFICE_MEMBER_KEY; values in ~/.virtual-office.json
 * ({ "apiUrl", "token", "memberKey" }) override env. OFFICE_CONFIG may point to another file.
 * No dependencies — Node 20+ only.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const NETWORK_TIMEOUT_MS = 1500;
const STDIN_TIMEOUT_MS = 1000;
const HARD_DEADLINE_MS = 3000;
const GIT_TIMEOUT_MS = 500;

/** @param {unknown} v */
const str = (v) => (typeof v === 'string' && v.length > 0 ? v : undefined);

function readConfig() {
  const cfg = {
    apiUrl: process.env.OFFICE_API_URL,
    token: process.env.OFFICE_TOKEN,
    memberKey: process.env.OFFICE_MEMBER_KEY,
  };
  try {
    const path = process.env.OFFICE_CONFIG || join(homedir(), '.virtual-office.json');
    // Strip a UTF-8 BOM (Windows PowerShell 5.1 `Set-Content -Encoding utf8` adds one).
    const file = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''));
    if (file && typeof file === 'object') {
      cfg.apiUrl = str(file.apiUrl) ?? cfg.apiUrl;
      cfg.token = str(file.token) ?? cfg.token;
      cfg.memberKey = str(file.memberKey) ?? cfg.memberKey;
    }
  } catch {
    // no config file — env only
  }
  return cfg;
}

function readStdin() {
  return new Promise((resolve) => {
    if (process.stdin.isTTY) return resolve('');
    let data = '';
    const done = () => resolve(data);
    const timer = setTimeout(done, STDIN_TIMEOUT_MS);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => {
      if (data.length < 256 * 1024) data += chunk;
    });
    process.stdin.on('end', () => {
      clearTimeout(timer);
      done();
    });
    process.stdin.on('error', () => {
      clearTimeout(timer);
      done();
    });
  });
}

/** Keep only small, non-sensitive fields of tool_input. */
export function trimToolInput(input) {
  if (!input || typeof input !== 'object') return undefined;
  const out = {};
  if (str(input.file_path)) out.file_path = input.file_path.slice(0, 500);
  if (str(input.notebook_path) && !out.file_path) out.file_path = input.notebook_path.slice(0, 500);
  if (str(input.command)) out.command = input.command.slice(0, 200);
  if (str(input.pattern)) out.pattern = input.pattern.slice(0, 200);
  if (str(input.description)) out.description = input.description.slice(0, 200);
  return out;
}

/** Repository name from a remote URL (https / ssh / local path). Never returns the URL itself. */
export function repoNameFromRemote(url) {
  const name = str(url)
    ?.trim()
    .replace(/[\\/]+$/, '')
    .split(/[\\/:]/)
    .pop()
    ?.replace(/\.git$/i, '');
  return str(name);
}

const git = (cwd, args) =>
  execFileSync('git', ['-C', cwd, ...args], {
    encoding: 'utf8',
    timeout: GIT_TIMEOUT_MS,
    stdio: ['ignore', 'pipe', 'ignore'],
    windowsHide: true,
  }).trim();

/**
 * { project, worktree, branch } of `cwd`: project = remote repo name (or the main checkout's folder),
 * worktree = folder of the current worktree. Empty object outside git or on any error.
 */
export function gitInfo(cwd) {
  try {
    const [top, common, branch] = git(cwd, [
      'rev-parse',
      '--path-format=absolute',
      '--show-toplevel',
      '--git-common-dir',
      '--abbrev-ref',
      'HEAD',
    ]).split(/\r?\n/);
    if (!top || !common) return {};
    let remote;
    try {
      remote = repoNameFromRemote(git(cwd, ['config', '--get', 'remote.origin.url']));
    } catch {
      // no remote
    }
    const mainRepo = basename(common) === '.git' ? basename(dirname(common)) : basename(common);
    return {
      project: (remote ?? mainRepo).slice(0, 100),
      worktree: basename(top).slice(0, 100),
      branch: branch && branch !== 'HEAD' ? branch.slice(0, 200) : undefined,
    };
  } catch {
    return {};
  }
}

/** git info is resolved once per session (first event) and cached in the temp dir. */
function cachedGitInfo(sessionId, cwd, hookEvent) {
  const dir = join(tmpdir(), 'virtual-office-hook');
  const file = join(dir, `${createHash('sha1').update(`${sessionId}|${cwd}`).digest('hex')}.json`);
  let info;
  try {
    info = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    info = gitInfo(cwd);
    try {
      mkdirSync(dir, { recursive: true });
      writeFileSync(file, JSON.stringify(info));
    } catch {
      // read-only temp dir: resolve again next time
    }
  }
  if (hookEvent === 'SessionEnd') rmSync(file, { force: true });
  return info;
}

/** Raw payload minus tool_input/tool_response, primitives only, strings capped. */
export function trimRaw(payload) {
  const out = {};
  for (const [k, v] of Object.entries(payload)) {
    if (k === 'tool_input' || k === 'tool_response') continue;
    if (typeof v === 'string') out[k] = v.slice(0, 500);
    else if (typeof v === 'number' || typeof v === 'boolean') out[k] = v;
  }
  return out;
}

async function main() {
  const cfg = readConfig();
  if (!cfg.apiUrl || !cfg.token || !cfg.memberKey) return;

  let payload = {};
  try {
    const parsed = JSON.parse((await readStdin()) || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) payload = parsed;
  } catch {
    // malformed stdin — keep going with what we have
  }

  const hookEvent = str(process.argv[2]) ?? str(payload.hook_event_name);
  const sessionId = str(payload.session_id);
  if (!hookEvent || !sessionId) return;

  const cwd = str(payload.cwd);
  const body = {
    memberKey: cfg.memberKey,
    hookEvent,
    sessionId,
    cwd,
    ...(cwd ? cachedGitInfo(sessionId, cwd, hookEvent) : {}),
    toolName: str(payload.tool_name),
    toolInput: trimToolInput(payload.tool_input),
    raw: trimRaw(payload),
  };

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), NETWORK_TIMEOUT_MS);
  try {
    await fetch(`${cfg.apiUrl.replace(/\/+$/, '')}/api/ingest/claude-code`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${cfg.token}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

// Only run when executed directly (allows importing helpers in tests).
const isMain = !!process.argv[1] && basename(process.argv[1]) === basename(fileURLToPath(import.meta.url));
if (isMain) {
  // Failsafe: whatever happens, we are gone within HARD_DEADLINE_MS.
  setTimeout(() => process.exit(0), HARD_DEADLINE_MS);
  main()
    .catch(() => {})
    .finally(() => process.exit(0));
}
