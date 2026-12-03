import { z } from 'zod';
import { TaskStatusSchema } from './enums';

const id = z.string().min(1).max(64);

/** Tool input fields we keep. Everything else (file contents, diffs…) is dropped. */
export const ToolInputSchema = z
  .object({
    file_path: z.string().max(500).optional(),
    command: z.string().max(200).optional(),
    pattern: z.string().max(200).optional(),
    description: z.string().max(200).optional(),
  })
  .partial();
export type ToolInput = z.infer<typeof ToolInputSchema>;

export const IngestClaudeCodeSchema = z.object({
  memberKey: z.string().min(1).max(100),
  hookEvent: z.string().min(1).max(50),
  sessionId: z.string().min(1).max(200),
  cwd: z.string().max(500).optional(),
  /** Git info resolved by the hook (repo name, worktree folder, branch). Never the remote URL. */
  project: z.string().max(100).optional(),
  worktree: z.string().max(100).optional(),
  branch: z.string().max(200).optional(),
  toolName: z.string().max(100).optional(),
  toolInput: z.record(z.unknown()).optional(),
  raw: z.record(z.unknown()).optional(),
});
export type IngestClaudeCodeInput = z.infer<typeof IngestClaudeCodeSchema>;

export const ManualStartSchema = z.object({ memberId: id, taskId: id.optional() });
export type ManualStartInput = z.infer<typeof ManualStartSchema>;

export const SessionPatchSchema = z.object({ taskId: id.nullable() });
export type SessionPatchInput = z.infer<typeof SessionPatchSchema>;

export const TaskCreateSchema = z.object({
  unitId: id,
  title: z.string().trim().min(1).max(200),
  status: TaskStatusSchema.optional(),
  assigneeId: id.nullable().optional(),
  link: z.string().url().max(500).nullable().optional(),
});
export type TaskCreateInput = z.infer<typeof TaskCreateSchema>;

export const TaskPatchSchema = z
  .object({
    title: z.string().trim().min(1).max(200),
    status: TaskStatusSchema,
    assigneeId: id.nullable(),
    link: z.string().url().max(500).nullable(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'Empty patch' });
export type TaskPatchInput = z.infer<typeof TaskPatchSchema>;

export const EventsQuerySchema = z.object({
  cursor: id.optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});
export type EventsQuery = z.infer<typeof EventsQuerySchema>;

/** Move a worktree (and its open sessions) to another desk. */
export const BindingPatchSchema = z.object({ memberId: id });
export type BindingPatchInput = z.infer<typeof BindingPatchSchema>;

export const JoinRoomSchema = z.object({ roomId: id });
export type JoinRoomInput = z.infer<typeof JoinRoomSchema>;
