import { Injectable, NotFoundException } from '@nestjs/common';
import type { MemberDto, RoomDto, RoomSnapshot } from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { eventMemberInclude, toEventDto, toSessionDto, toTaskDto, toUnitDto } from '../common/mappers';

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
    const room = await this.prisma.room.findUnique({
      where: { id: roomId },
      include: {
        units: {
          orderBy: { code: 'asc' },
          include: {
            tasks: { orderBy: { createdAt: 'asc' } },
            members: {
              orderBy: { name: 'asc' },
              include: { sessions: { where: { endedAt: null }, orderBy: { lastEventAt: 'desc' }, take: 1 } },
            },
          },
        },
      },
    });
    if (!room) throw new NotFoundException(`Room ${roomId} not found`);

    const members = room.units.flatMap((u) => u.members);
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

    const memberDtos: MemberDto[] = members.map((m, i) => ({
      id: m.id,
      unitId: m.unitId,
      name: m.name,
      kind: m.kind,
      avatarKey: m.avatarKey,
      deskX: m.deskX,
      deskY: m.deskY,
      activeSession: m.sessions[0] ? toSessionDto(m.sessions[0]) : null,
      recentEvents: (perMember[i] ?? []).map(toEventDto),
    }));

    return {
      room: { id: room.id, name: room.name },
      units: room.units.map(toUnitDto),
      members: memberDtos,
      tasks: room.units.flatMap((u) => u.tasks).map(toTaskDto),
      recentEvents: roomEvents.map(toEventDto),
      serverTime: new Date().toISOString(),
    };
  }
}
