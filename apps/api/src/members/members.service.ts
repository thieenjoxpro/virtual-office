import { Injectable } from '@nestjs/common';
import type { Member, Unit } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  findByHookKey(hookKey: string): Promise<(Member & { unit: Unit }) | null> {
    return this.prisma.member.findUnique({ where: { hookKey }, include: { unit: true } });
  }

  findById(id: string): Promise<(Member & { unit: Unit }) | null> {
    return this.prisma.member.findUnique({ where: { id }, include: { unit: true } });
  }
}
