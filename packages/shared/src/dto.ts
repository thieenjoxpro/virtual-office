import type { MemberKind, SessionSource, SessionStatus, TaskStatus } from './enums';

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
  startedAt: string;
  endedAt: string | null;
  lastEventAt: string;
}

export interface MemberDto {
  id: string;
  unitId: string;
  name: string;
  kind: MemberKind;
  avatarKey: string;
  deskX: number;
  deskY: number;
  /**
   * All open sessions (several when running parallel agents, e.g. Orca / worktrees).
   * Ordered by `compareSessionsByAttention` (most urgent first).
   */
  openSessions: SessionDto[];
  /** The session the office shows for this member: `openSessions[0]` or null. */
  activeSession: SessionDto | null;
  recentEvents: EventDto[];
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
