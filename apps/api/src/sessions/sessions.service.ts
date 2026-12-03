import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type Session } from '@prisma/client';
import {
  deriveStatus,
  isTerminalStatus,
  summarizeEvent,
  type EventDto,
  type EventsQuery,
  type ManualStartInput,
  type SessionDetail,
  type SessionDto,
  type StatusEventInput,
} from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { eventMemberInclude, toEventDetailDto, toEventDto, toSessionDto } from '../common/mappers';
import { RealtimeService } from '../realtime/realtime.service';

/** A session waiting for input is only considered abandoned after this long. */
export const WAITING_STALE_MS = 12 * 60 * 60_000;

export interface AppliedEvent {
  session: SessionDto;
  event: EventDto;
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  async get(id: string, query: EventsQuery): Promise<SessionDetail> {
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) throw new NotFoundException(`Session ${id} not found`);
    const events = await this.prisma.event.findMany({
      where: { sessionId: id },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      include: eventMemberInclude,
    });
    const hasMore = events.length > query.limit;
    const page = hasMore ? events.slice(0, query.limit) : events;
    return {
      session: toSessionDto(session),
      events: page.map(toEventDetailDto),
      nextCursor: hasMore ? (page[page.length - 1]?.id ?? null) : null,
    };
  }

  /**
   * Append an event to a session (events are append-only), derive the new status
   * and broadcast `session:event` + `member:status`.
   */
  async applyEvent(
    session: Session,
    input: StatusEventInput & { payload: Prisma.InputJsonValue },
  ): Promise<AppliedEvent> {
    const status = deriveStatus(input, session.status);
    const now = new Date();
    const [event, updated] = await this.prisma.$transaction([
      this.prisma.event.create({
        data: {
          sessionId: session.id,
          type: input.type,
          toolName: input.toolName ?? null,
          summary: summarizeEvent(input),
          payload: input.payload,
          createdAt: now,
        },
        include: eventMemberInclude,
      }),
      this.prisma.session.update({
        where: { id: session.id },
        data: {
          status,
          lastEventAt: now,
          ...(isTerminalStatus(status) ? { endedAt: session.endedAt ?? now } : {}),
          ...(input.cwd && !session.cwd ? { cwd: input.cwd } : {}),
        },
      }),
    ]);
    const result = { session: toSessionDto(updated), event: toEventDto(event) };
    await this.broadcast(result.session, result.event);
    return result;
  }

  async manualStart(input: ManualStartInput): Promise<SessionDto> {
    const member = await this.prisma.member.findUnique({ where: { id: input.memberId } });
    if (!member) throw new BadRequestException(`Member ${input.memberId} not found`);
    if (input.taskId) await this.assertTask(input.taskId);

    // One open session per member: close whatever is still open.
    const open = await this.prisma.session.findMany({ where: { memberId: member.id, endedAt: null } });
    for (const s of open)
      await this.applyEvent(s, { type: 'manual_stop', payload: { reason: 'superseded' } });

    const session = await this.prisma.session.create({
      data: { memberId: member.id, taskId: input.taskId ?? null, source: 'MANUAL', status: 'CODING' },
    });
    const { session: dto } = await this.applyEvent(session, { type: 'manual_start', payload: {} });
    return dto;
  }

  async stop(id: string): Promise<SessionDto> {
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) throw new NotFoundException(`Session ${id} not found`);
    if (session.endedAt) return toSessionDto(session);
    const { session: dto } = await this.applyEvent(session, { type: 'manual_stop', payload: {} });
    return dto;
  }

  async assignTask(id: string, taskId: string | null): Promise<SessionDto> {
    const session = await this.prisma.session.findUnique({ where: { id } });
    if (!session) throw new NotFoundException(`Session ${id} not found`);
    if (taskId) await this.assertTask(taskId);
    const updated = await this.prisma.session.update({ where: { id }, data: { taskId } });
    const dto = toSessionDto(updated);
    await this.broadcast(dto, null);
    return dto;
  }

  /** Close the member's other Claude Code sessions with no event for `maxIdleMs` (used by ingest). */
  async closeStaleSessions(memberId: string, exceptId: string | null, maxIdleMs: number): Promise<number> {
    const now = Date.now();
    const stale = await this.prisma.session.findMany({
      where: {
        memberId,
        endedAt: null,
        source: 'CLAUDE_CODE',
        ...(exceptId ? { id: { not: exceptId } } : {}),
        // Parallel agents (Orca, worktrees…): a session waiting for the human is kept much longer.
        OR: [
          { status: { not: 'WAITING_INPUT' }, lastEventAt: { lt: new Date(now - maxIdleMs) } },
          { status: 'WAITING_INPUT', lastEventAt: { lt: new Date(now - WAITING_STALE_MS) } },
        ],
      },
    });
    for (const s of stale) {
      const ended = await this.prisma.session.update({
        where: { id: s.id },
        data: { status: 'DONE', endedAt: new Date() },
      });
      await this.broadcast(toSessionDto(ended), null);
    }
    return stale.length;
  }

  /**
   * Close Claude Code sessions whose SessionEnd never arrived (tab killed, server asleep…):
   * no event for `idleMs` (WAITING_INPUT: WAITING_STALE_MS). Periodic job, all members —
   * otherwise an abandoned session would keep its worktree desk busy forever.
   */
  async closeAbandonedSessions(idleMs: number): Promise<number> {
    const now = Date.now();
    const stale = await this.prisma.session.findMany({
      where: {
        endedAt: null,
        source: 'CLAUDE_CODE',
        OR: [
          { status: { not: 'WAITING_INPUT' }, lastEventAt: { lt: new Date(now - idleMs) } },
          { status: 'WAITING_INPUT', lastEventAt: { lt: new Date(now - WAITING_STALE_MS) } },
        ],
      },
    });
    for (const s of stale) {
      const ended = await this.prisma.session.update({
        where: { id: s.id },
        data: { status: 'DONE', endedAt: new Date() },
      });
      await this.broadcast(toSessionDto(ended), null);
    }
    return stale.length;
  }

  /**
   * Mark open sessions with no event for `idleMs` as IDLE (periodic job).
   * MANUAL sessions are excluded: they have no event stream, the user stops them explicitly.
   */
  async markIdleSessions(idleMs: number): Promise<number> {
    const candidates = await this.prisma.session.findMany({
      where: {
        endedAt: null,
        source: { not: 'MANUAL' },
        // WAITING_INPUT stays visible: the agent is blocked on a human, not idle.
        status: { notIn: ['IDLE', 'DONE', 'WAITING_INPUT'] },
        lastEventAt: { lt: new Date(Date.now() - idleMs) },
      },
    });
    for (const s of candidates) {
      const updated = await this.prisma.session.update({ where: { id: s.id }, data: { status: 'IDLE' } });
      await this.broadcast(toSessionDto(updated), null);
    }
    return candidates.length;
  }

  private async broadcast(session: SessionDto, event: EventDto | null): Promise<void> {
    const member = await this.prisma.member.findUnique({
      where: { id: session.memberId },
      select: { unit: { select: { roomId: true } } },
    });
    if (!member) return;
    const roomId = member.unit.roomId;
    if (event) this.realtime.sessionEvent(roomId, { sessionId: session.id, event });
    // When the member's session closed, they may still have another open one (rare); report the closed one.
    this.realtime.memberStatus(roomId, {
      memberId: session.memberId,
      sessionId: session.id,
      status: session.status,
      summary: event?.summary ?? null,
      at: new Date().toISOString(),
      session: session.endedAt ? null : session,
    });
  }

  private async assertTask(taskId: string): Promise<void> {
    const t = await this.prisma.task.findUnique({ where: { id: taskId }, select: { id: true } });
    if (!t) throw new BadRequestException(`Task ${taskId} not found`);
  }
}
