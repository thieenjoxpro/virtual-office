import { z } from 'zod';

export const MEMBER_KINDS = ['HUMAN', 'AI_AGENT'] as const;
export const SESSION_SOURCES = ['CLAUDE_CODE', 'MANUAL', 'GITHUB'] as const;
export const SESSION_STATUSES = [
  'IDLE',
  'THINKING',
  'CODING',
  'TESTING',
  'WAITING_INPUT',
  'BLOCKED',
  'DONE',
] as const;
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'REVIEW', 'DONE'] as const;

export const MemberKindSchema = z.enum(MEMBER_KINDS);
export const SessionSourceSchema = z.enum(SESSION_SOURCES);
export const SessionStatusSchema = z.enum(SESSION_STATUSES);
export const TaskStatusSchema = z.enum(TASK_STATUSES);

export type MemberKind = z.infer<typeof MemberKindSchema>;
export type SessionSource = z.infer<typeof SessionSourceSchema>;
export type SessionStatus = z.infer<typeof SessionStatusSchema>;
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

/** Claude Code hook event names we understand. Unknown names are still stored. */
export const CLAUDE_HOOK_EVENTS = [
  'SessionStart',
  'PreToolUse',
  'PostToolUse',
  'Notification',
  'Stop',
  'SessionEnd',
] as const;
export type ClaudeHookEvent = (typeof CLAUDE_HOOK_EVENTS)[number];

/** Event types produced by the UI for MANUAL sessions. */
export const MANUAL_EVENTS = ['manual_start', 'manual_stop'] as const;
export type ManualEvent = (typeof MANUAL_EVENTS)[number];
