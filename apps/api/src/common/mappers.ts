import type { Event, Session, Task, Unit, WorkspaceBinding } from '@prisma/client';
import type { BindingDto, EventDetailDto, EventDto, SessionDto, TaskDto, UnitDto } from '@vo/shared';

export const toBindingDto = (b: WorkspaceBinding): BindingDto => ({
  id: b.id,
  memberId: b.memberId,
  project: b.project,
  worktree: b.worktree,
  lastSeenAt: b.lastSeenAt.toISOString(),
});

export type EventWithMember = Event & { session: { memberId: string } };

/** Prisma include fragment that gives events their memberId. */
export const eventMemberInclude = { session: { select: { memberId: true } } } as const;

export const toSessionDto = (s: Session): SessionDto => ({
  id: s.id,
  memberId: s.memberId,
  taskId: s.taskId,
  source: s.source,
  externalId: s.externalId,
  status: s.status,
  cwd: s.cwd,
  workspace: s.workspace,
  branch: s.branch,
  startedAt: s.startedAt.toISOString(),
  endedAt: s.endedAt?.toISOString() ?? null,
  lastEventAt: s.lastEventAt.toISOString(),
});

export const toEventDto = (e: EventWithMember): EventDto => ({
  id: e.id,
  sessionId: e.sessionId,
  memberId: e.session.memberId,
  type: e.type,
  toolName: e.toolName,
  summary: e.summary,
  createdAt: e.createdAt.toISOString(),
});

export const toEventDetailDto = (e: EventWithMember): EventDetailDto => ({
  ...toEventDto(e),
  payload: e.payload,
});

export const toTaskDto = (t: Task): TaskDto => ({
  id: t.id,
  unitId: t.unitId,
  assigneeId: t.assigneeId,
  title: t.title,
  status: t.status,
  link: t.link,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

export const toUnitDto = (u: Unit): UnitDto => ({
  id: u.id,
  roomId: u.roomId,
  code: u.code,
  name: u.name,
  color: u.color,
  zoneX: u.zoneX,
  zoneY: u.zoneY,
  zoneW: u.zoneW,
  zoneH: u.zoneH,
});
