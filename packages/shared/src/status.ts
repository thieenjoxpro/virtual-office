import type { SessionStatus } from './enums';
import type { ToolInput } from './schemas';

export interface StatusEventInput {
  /** Hook event name (`PreToolUse`…) or manual event (`manual_start`…). */
  type: string;
  toolName?: string | null;
  toolInput?: ToolInput | null;
  /** Raw hook payload (used for Notification messages). */
  raw?: Record<string, unknown> | null;
  cwd?: string | null;
}

const TEST_RE = /test|jest|vitest|pytest|playwright/i;
const CODING_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);
const THINKING_TOOLS = new Set(['Read', 'Grep', 'Glob', 'WebFetch', 'WebSearch']);

/** Pure status machine shared by API (ingest) and web (optimistic UI). */
export function deriveStatus(event: StatusEventInput, prev: SessionStatus): SessionStatus {
  switch (event.type) {
    case 'SessionStart':
      return 'THINKING';
    case 'PreToolUse': {
      const tool = event.toolName ?? '';
      if (tool === 'Bash' && TEST_RE.test(event.toolInput?.command ?? '')) return 'TESTING';
      if (CODING_TOOLS.has(tool)) return 'CODING';
      if (THINKING_TOOLS.has(tool)) return 'THINKING';
      return 'CODING';
    }
    case 'PostToolUse':
      return prev;
    case 'Notification':
      return 'WAITING_INPUT';
    case 'Stop':
      return 'IDLE';
    case 'SessionEnd':
    case 'manual_stop':
      return 'DONE';
    case 'manual_start':
      return 'CODING';
    default:
      return prev;
  }
}

/** How much a status needs a human's attention (higher = more urgent). */
export const STATUS_ATTENTION: Record<SessionStatus, number> = {
  WAITING_INPUT: 6,
  BLOCKED: 5,
  TESTING: 4,
  CODING: 3,
  THINKING: 2,
  IDLE: 1,
  DONE: 0,
};

interface SessionLike {
  status: SessionStatus;
  lastEventAt: string;
}

/** Most urgent first; ties → most recent activity first. */
export function compareSessionsByAttention(a: SessionLike, b: SessionLike): number {
  return (
    STATUS_ATTENTION[b.status] - STATUS_ATTENTION[a.status] ||
    Date.parse(b.lastEventAt) - Date.parse(a.lastEventAt)
  );
}

/** Sorts open sessions and picks the one representing the member (parallel sessions → most urgent). */
export function arrangeOpenSessions<T extends SessionLike>(
  sessions: T[],
): { openSessions: T[]; activeSession: T | null } {
  const openSessions = [...sessions].sort(compareSessionsByAttention);
  return { openSessions, activeSession: openSessions[0] ?? null };
}

/** Last path segment of a cwd (worktree / project name), Windows or POSIX. */
export function cwdLabel(cwd: string | null | undefined): string | null {
  if (!cwd) return null;
  const parts = cwd.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
  return parts[parts.length - 1] || null;
}

/** Statuses after which the session is closed (`endedAt` set). */
export const isTerminalStatus = (s: SessionStatus): boolean => s === 'DONE';

const truncate = (s: string, n: number): string => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/** Show a path relative to cwd when possible, normalising Windows separators. */
export function displayPath(filePath: string, cwd?: string | null): string {
  const norm = (p: string) => p.replace(/\\/g, '/');
  const fp = norm(filePath);
  if (cwd) {
    const base = norm(cwd).replace(/\/+$/, '') + '/';
    if (fp.toLowerCase().startsWith(base.toLowerCase())) return fp.slice(base.length);
  }
  return fp;
}

function describeTool(event: StatusEventInput): string {
  const tool = event.toolName ?? 'Tool';
  const input = event.toolInput ?? {};
  if (input.file_path) return `${tool} ${truncate(displayPath(input.file_path, event.cwd), 80)}`;
  if (tool === 'Bash' && input.command)
    return `Bash: ${truncate(input.command.replace(/\s+/g, ' ').trim(), 80)}`;
  if (input.pattern) return `${tool} "${truncate(input.pattern, 60)}"`;
  if (input.description) return `${tool}: ${truncate(input.description, 80)}`;
  return tool;
}

/** One-line human summary of an event, e.g. `Edit src/app.ts`, `Bash: pnpm test`. */
export function summarizeEvent(event: StatusEventInput): string {
  switch (event.type) {
    case 'SessionStart':
      return 'Session started';
    case 'PreToolUse':
      return describeTool(event);
    case 'PostToolUse':
      return `${describeTool(event)} ✓`;
    case 'Notification': {
      const msg = event.raw?.['message'];
      return typeof msg === 'string' && msg.trim() ? truncate(msg.trim(), 100) : 'Waiting for approval';
    }
    case 'Stop':
      return 'Finished responding';
    case 'SessionEnd':
      return 'Session ended';
    case 'manual_start':
      return 'Started working';
    case 'manual_stop':
      return 'Stopped working';
    default:
      return event.type;
  }
}

/** Keep only whitelisted tool input fields, truncated (never file contents). */
export function sanitizeToolInput(input: unknown): ToolInput {
  if (!input || typeof input !== 'object') return {};
  const src = input as Record<string, unknown>;
  const out: ToolInput = {};
  const pick = (k: keyof ToolInput, max: number) => {
    const v = src[k];
    if (typeof v === 'string' && v.length > 0) out[k] = v.slice(0, max);
  };
  pick('file_path', 500);
  pick('command', 200);
  pick('pattern', 200);
  pick('description', 200);
  return out;
}
