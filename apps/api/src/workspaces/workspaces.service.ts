import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma, type Member, type WorkspaceBinding } from '@prisma/client';
import {
  AUTO_ASSIGN_UNIT,
  BINDING_ACTIVE_MS,
  pickAutoName,
  resolveWorkspace,
  slugify,
  workspaceKey,
  workspaceLabel,
  type BindingDto,
  type Workspace,
} from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { toBindingDto } from '../common/mappers';

/** Writes of lastSeenAt are throttled to one per minute per row. */
const TOUCH_EVERY_MS = 60_000;
/** Workspace used when a session's project / worktree cannot be determined. */
export const UNKNOWN_PROJECT = 'Khác';

export const DEFAULT_ROOM_NAME = 'VLG Office';
export const DEV_UNIT = { code: AUTO_ASSIGN_UNIT, name: 'Development', color: '#3b82f6', sortOrder: 0 };

export interface ResolvedDesk {
  memberId: string;
  roomId: string;
  workspace: Workspace | null;
}

const isUniqueViolation = (e: unknown): boolean =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class WorkspacesService {
  private readonly logger = new Logger(WorkspacesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
  ) {}

  /**
   * Which desk a new Claude Code session lands on:
   *   1. a member whose hookKey equals the hook's memberKey (explicitly pinned machine / person);
   *   2. the desk the session's worktree is already bound to;
   *   3. otherwise the first free DEV desk (or a new one) — and the worktree is bound to it.
   */
  async resolveDesk(input: {
    memberKey: string;
    cwd?: string;
    project?: string;
    worktree?: string;
  }): Promise<ResolvedDesk> {
    const workspace = resolveWorkspace(input);
    const pinned = await this.prisma.member.findUnique({
      where: { hookKey: input.memberKey },
      include: { unit: { select: { roomId: true } } },
    });
    if (pinned) return { memberId: pinned.id, roomId: pinned.unit.roomId, workspace };

    const ws = workspace ?? { project: UNKNOWN_PROJECT, worktree: input.memberKey };
    const key = workspaceKey(input.memberKey, ws);
    const existing = await this.findBinding(key);
    if (existing) return { memberId: existing.memberId, roomId: existing.roomId, workspace: ws };

    const roomId = await this.defaultRoomId();
    const member = await this.pickFreeDesk(roomId);
    try {
      await this.prisma.workspaceBinding.create({
        data: {
          key,
          owner: input.memberKey,
          project: ws.project,
          worktree: ws.worktree,
          memberId: member.id,
        },
      });
      this.logger.log(`Worktree ${workspaceLabel(ws)} → ${member.name}`);
    } catch (e) {
      // Two hooks of a brand-new worktree raced: use the winner's desk.
      if (!isUniqueViolation(e)) throw e;
      const winner = await this.findBinding(key);
      if (winner) return { memberId: winner.memberId, roomId: winner.roomId, workspace: ws };
      throw e;
    }
    this.realtime.officeChanged(roomId);
    return { memberId: member.id, roomId, workspace: ws };
  }

  /** Keep the desk / binding "active" (throttled). */
  async touch(memberId: string, owner: string, workspace: Workspace | null): Promise<void> {
    const now = new Date();
    const before = new Date(now.getTime() - TOUCH_EVERY_MS);
    await this.prisma.member.updateMany({
      where: { id: memberId, OR: [{ lastSeenAt: null }, { lastSeenAt: { lt: before } }] },
      data: { lastSeenAt: now },
    });
    if (workspace)
      await this.prisma.workspaceBinding.updateMany({
        where: { key: workspaceKey(owner, workspace), lastSeenAt: { lt: before } },
        data: { lastSeenAt: now },
      });
  }

  /** Move a worktree — and its open sessions — to another desk. */
  async moveBinding(id: string, memberId: string): Promise<BindingDto> {
    const binding = await this.prisma.workspaceBinding.findUnique({
      where: { id },
      include: { member: { include: { unit: { select: { roomId: true } } } } },
    });
    if (!binding) throw new NotFoundException(`Binding ${id} not found`);
    const target = await this.prisma.member.findUnique({
      where: { id: memberId },
      include: { unit: { select: { roomId: true } } },
    });
    if (!target) throw new BadRequestException(`Member ${memberId} not found`);
    const [updated] = await this.prisma.$transaction([
      this.prisma.workspaceBinding.update({ where: { id }, data: { memberId, lastSeenAt: new Date() } }),
      this.prisma.session.updateMany({
        where: {
          memberId: binding.memberId,
          endedAt: null,
          workspace: workspaceLabel(binding),
        },
        data: { memberId },
      }),
    ]);
    this.realtime.officeChanged(binding.member.unit.roomId);
    if (target.unit.roomId !== binding.member.unit.roomId) this.realtime.officeChanged(target.unit.roomId);
    return toBindingDto(updated);
  }

  private async findBinding(key: string): Promise<(WorkspaceBinding & { roomId: string }) | null> {
    const b = await this.prisma.workspaceBinding.findUnique({
      where: { key },
      include: { member: { select: { unit: { select: { roomId: true } } } } },
    });
    return b ? { ...b, roomId: b.member.unit.roomId } : null;
  }

  async defaultRoomId(): Promise<string> {
    const room = await this.prisma.room.findFirst({ orderBy: { createdAt: 'asc' } });
    return (room ?? (await this.prisma.room.create({ data: { name: DEFAULT_ROOM_NAME } }))).id;
  }

  /**
   * First DEV desk with no recently active worktree and no open session (seeded people first,
   * then auto desks, oldest first). None free → create a new desk with a name from the pool.
   */
  private async pickFreeDesk(roomId: string): Promise<Member> {
    const unit = await this.devUnit(roomId);
    const cutoff = new Date(Date.now() - BINDING_ACTIVE_MS);
    const members = await this.prisma.member.findMany({
      where: { unitId: unit.id },
      orderBy: [{ auto: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
      include: {
        bindings: { where: { lastSeenAt: { gte: cutoff } }, select: { id: true } },
        sessions: { where: { endedAt: null }, select: { id: true } },
      },
    });
    const free = members.find((m) => m.bindings.length === 0 && m.sessions.length === 0);
    if (free) {
      // Its old worktrees went quiet: release them (they get a desk again if they come back).
      await this.prisma.workspaceBinding.deleteMany({ where: { memberId: free.id } });
      return free;
    }
    return this.createAutoDesk(roomId, unit.id);
  }

  private async devUnit(roomId: string) {
    const found = await this.prisma.unit.findUnique({
      where: { roomId_code: { roomId, code: DEV_UNIT.code } },
    });
    if (found) return found;
    try {
      return await this.prisma.unit.create({ data: { roomId, ...DEV_UNIT } });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
      return this.prisma.unit.findUniqueOrThrow({ where: { roomId_code: { roomId, code: DEV_UNIT.code } } });
    }
  }

  private async createAutoDesk(roomId: string, unitId: string): Promise<Member> {
    const used = await this.prisma.member.findMany({
      where: { unit: { roomId } },
      select: { name: true, hookKey: true },
    });
    const name = pickAutoName(used.map((m) => m.name));
    const keys = new Set(used.map((m) => m.hookKey));
    let hookKey = `auto-${slugify(name)}`;
    for (let i = 2; keys.has(hookKey); i++) hookKey = `auto-${slugify(name)}-${i}`;
    const member = await this.prisma.member.create({
      data: { unitId, name, title: 'Dev', kind: 'HUMAN', auto: true, hookKey, avatarKey: hookKey },
    });
    this.logger.log(`Created desk ${name} (${hookKey})`);
    return member;
  }
}
