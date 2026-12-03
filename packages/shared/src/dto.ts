import type { MemberKind, SessionSource, SessionStatus, TaskStatus } from './enums';
import type { OfficeLayout } from './layout';

/** Wire DTOs (dates are ISO strings). */
export interface RoomDto {
  id: string;
  name: string;
}

export interface UnitDto {
  id: string;
  roomId: string;
  code: string;
  name: string;
  color: string;
  zoneX: number;
  zoneY: number;
  zoneW: number;
  zoneH: number;
}

export interface EventDto {
  id: string;
  sessionId: string;
  memberId: string;
  type: string;
  toolName: string | null;
  summary: string | null;
  createdAt: string;
}

export interface EventDetailDto extends EventDto {
  payload: unknown;
}

export interface SessionDto {
  id: string;
  memberId: string;
  taskId: string | null;
  source: SessionSource;
  externalId: string | null;
  status: SessionStatus;
  cwd: string | null;
  /** "project/worktree" when known. */
  workspace: string | null;
  branch: string | null;
  startedAt: string;
  endedAt: string | null;
  lastEventAt: string;
}

export interface MemberDto {
  id: string;
  unitId: string;
  name: string;
  /** Job title shown on the desk, e.g. "Senior BA". */
  title: string | null;
  kind: MemberKind;
  avatarKey: string;
  /** Desk created automatically for a new worktree. */
  auto: boolean;
  deskX: number;
  deskY: number;
  /** Worktrees currently assigned to this desk. */
  bindings: BindingDto[];
  /**
   * All open sessions (several when running parallel agents, e.g. Orca / worktrees).
   * Ordered by `compareSessionsByAttention` (most urgent first).
   */
  openSessions: SessionDto[];
  /** The session the office shows for this member: `openSessions[0]` or null. */
  activeSession: SessionDto | null;
  recentEvents: EventDto[];
}

export interface BindingDto {
  id: string;
  memberId: string;
  project: string;
  worktree: string;
  lastSeenAt: string;
}

export interface TaskDto {
  id: string;
  unitId: string;
  assigneeId: string | null;
  title: string;
  status: TaskStatus;
  link: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RoomSnapshot {
  room: RoomDto;
  units: UnitDto[];
  members: MemberDto[];
  tasks: TaskDto[];
  /** Latest events across the whole room (activity feed). */
  recentEvents: EventDto[];
  /** Computed map: zone / desk coordinates in `units` and `members` come from it. */
  layout: Pick<OfficeLayout, 'mapW' | 'mapH' | 'lobby' | 'spawn'>;
  serverTime: string;
}

export interface SessionDetail {
  session: SessionDto;
  events: EventDetailDto[];
  nextCursor: string | null;
}

/** Realtime (Socket.IO namespace `/office`). */
export const SOCKET_NAMESPACE = '/office';
export const SocketEvents = {
  join: 'join',
  joined: 'joined',
  memberStatus: 'member:status',
  sessionEvent: 'session:event',
  taskUpdated: 'task:updated',
  /** Desks / units / worktree bindings changed → clients refetch the snapshot. */
  officeChanged: 'office:changed',
} as const;

export interface MemberStatusPayload {
  memberId: string;
  sessionId: string | null;
  status: SessionStatus | null;
  summary: string | null;
  at: string;
  /** Full session (null when the member has no open session any more). */
  session: SessionDto | null;
}

export interface SessionEventPayload {
  sessionId: string;
  event: EventDto;
}

export interface TaskUpdatedPayload {
  task: TaskDto;
}

export const socketRoom = (roomId: string): string => `room:${roomId}`;
