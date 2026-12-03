/**
 * Workspace identity: which project / worktree a Claude Code session runs in.
 * Each worktree is bound to one desk (member) of the DEV unit.
 */
export interface Workspace {
  project: string;
  worktree: string;
}

/** Unit that receives automatically assigned worktrees. */
export const AUTO_ASSIGN_UNIT = 'DEV';
/** A desk whose worktrees had no activity for this long is free for a new worktree. */
export const BINDING_ACTIVE_MS = 3 * 24 * 60 * 60_000;
/** Automatically created desks with no activity for this long are hidden from the office. */
export const AUTO_MEMBER_HIDE_MS = 7 * 24 * 60 * 60_000;
/** Session ids used by the installer's connection test: accepted, never stored. */
export const INSTALL_CHECK_PREFIX = 'install-check-';

const clean = (s: string | null | undefined): string | null => {
  const v = s?.trim().replace(/[\\/]+$/, '');
  return v ? v.slice(0, 100) : null;
};

/** Orca IDE layout: …/orca/workspaces/<project>/<worktree>[/subdir…] */
const ORCA_RE = /[\\/]orca[\\/]workspaces[\\/]([^\\/]+)[\\/]([^\\/]+)/i;

/**
 * Resolve the workspace of a session. Prefers the git info sent by the hook; falls back to the
 * Orca path layout (older hooks only send `cwd`). Returns null when it cannot tell.
 */
export function resolveWorkspace(input: {
  project?: string | null;
  worktree?: string | null;
  cwd?: string | null;
}): Workspace | null {
  const project = clean(input.project);
  const worktree = clean(input.worktree);
  if (project && worktree) return { project, worktree };
  const m = input.cwd ? ORCA_RE.exec(input.cwd) : null;
  if (m?.[1] && m[2]) return { project: m[1], worktree: m[2] };
  return null;
}

/** Stable key of a workspace on one machine (owner = the hook's memberKey). */
export function workspaceKey(owner: string, ws: Workspace): string {
  return `${owner}|${ws.project}|${ws.worktree}`.toLowerCase();
}

export const workspaceLabel = (ws: Workspace): string => `${ws.project}/${ws.worktree}`;

/** URL/key friendly slug, Vietnamese diacritics removed: "Văn Thiện" → "van-thien". */
export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Names given to desks created automatically when every DEV desk is busy. */
export const AUTO_NAME_POOL = [
  'Minh Trần',
  'Quốc Huy',
  'Gia Bảo',
  'Hải Đăng',
  'Thảo Vy',
  'Đức Anh',
  'Ngọc Hân',
  'Tuấn Kiệt',
  'Phương Nam',
  'Khánh An',
  'Bảo Long',
  'Mỹ Linh',
  'Trung Kiên',
  'Hoàng Yến',
  'Nhật Minh',
  'Thanh Tâm',
] as const;

/** First pool name not used yet (falls back to "Dev N"). */
export function pickAutoName(used: Iterable<string>): string {
  const taken = new Set([...used].map((n) => n.toLowerCase()));
  const free = AUTO_NAME_POOL.find((n) => !taken.has(n.toLowerCase()));
  if (free) return free;
  for (let i = 1; ; i++) if (!taken.has(`dev ${i}`)) return `Dev ${i}`;
}
