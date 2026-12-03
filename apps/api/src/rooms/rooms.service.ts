import { Injectable, NotFoundException } from '@nestjs/common';
import {
  AUTO_MEMBER_HIDE_MS,
  BINDING_ACTIVE_MS,
  arrangeOpenSessions,
  computeLayout,
  type MemberDto,
  type RoomDto,
  type RoomSnapshot,
} from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import {
  eventMemberInclude,
  toBindingDto,
  toEventDto,
  toSessionDto,
  toTaskDto,
  toUnitDto,
} from '../common/mappers';

const MEMBER_EVENTS = 10;
const ROOM_EVENTS = 30;

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<RoomDto[]> {
    const rooms = await this.prisma.room.findMany({ orderBy: { createdAt: 'asc' } });
    return rooms.map((r) => ({ id: r.id, name: r.name }));
  }

  async snapshot(roomId: string): Promise<RoomSnapshot> {
    const now = Date.now();
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        units: {
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }, { code: 'asc' }],
          include: {
            tasks: { orderBy: { createdAt: 'asc' } },
            members: {
              orderBy: [{ auto: 'asc' }, { createdAt: 'asc' }, { name: 'asc' }],
              include: {
                sessions: { where: { endedAt: null } },
                bindings: {
                  where: { lastSeenAt: { gte: new Date(now - BINDING_ACTIVE_MS) } },
                  orderBy: { lastSeenAt: 'desc' },
                },
              },
            },
          },
        },
      },
    });
    if (!room) throw new NotFoundException(`Room ${roomId} not found`);

    // Desks created automatically disappear after a week without activity (they come back if needed).
    const visible = (m: (typeof room.units)[number]['members'][number]) =>
      !m.auto ||
      m.sessions.length > 0 ||
      (m.lastSeenAt !== null && now - m.lastSeenAt.getTime() < AUTO_MEMBER_HIDE_MS);
    const units = room.units.map((u) => ({ ...u, members: u.members.filter(visible) }));

    const layout = computeLayout(units.map((u) => ({ id: u.id, memberIds: u.members.map((m) => m.id) })));
    const members = units.flatMap((u) => u.members);
    const memberIds = members.map((m) => m.id);

    const [perMember, roomEvents] = await Promise.all([
      Promise.all(
        memberIds.map((memberId) =>
          this.prisma.event.findMany({
            where: { session: { memberId } },
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
            take: MEMBER_EVENTS,
            include: eventMemberInclude,
          }),
        ),
      ),
      this.prisma.event.findMany({
        where: { session: { memberId: { in: memberIds } } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: ROOM_EVENTS,
        include: eventMemberInclude,
      }),
    ]);

    const memberDtos: MemberDto[] = members.map((m, i) => {
      const desk = layout.desks[m.id] ?? { x: 0, y: 0 };
      return {
        id: m.id,
        unitId: m.unitId,
        name: m.name,
        title: m.title,
        kind: m.kind,
        avatarKey: m.avatarKey,
        auto: m.auto,
        deskX: desk.x,
        deskY: desk.y,
        bindings: m.bindings.map(toBindingDto),
        ...arrangeOpenSessions(m.sessions.map(toSessionDto)),
        recentEvents: (perMember[i] ?? []).map(toEventDto),
      };
    });

    return {
      room: { id: room.id, name: room.name },
      units: units.map((u) => ({ ...toUnitDto(u), ...layout.zones[u.id]! })),
      members: memberDtos,
      tasks: units.flatMap((u) => u.tasks).map(toTaskDto),
      recentEvents: roomEvents.map(toEventDto),
      layout: { mapW: layout.mapW, mapH: layout.mapH, lobby: layout.lobby, spawn: layout.spawn },
      serverTime: new Date().toISOString(),
    };
  }
}
