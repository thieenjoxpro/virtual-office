import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { TaskCreateInput, TaskDto, TaskPatchInput } from '@vo/shared';
import { PrismaService } from '../prisma/prisma.service';
import { toTaskDto } from '../common/mappers';

export interface TaskChange {
  task: TaskDto;
  roomId: string;
}

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async listByUnit(unitId: string): Promise<TaskDto[]> {
    const unit = await this.prisma.unit.findUnique({ where: { id: unitId }, select: { id: true } });
    if (!unit) throw new NotFoundException(`Unit ${unitId} not found`);
    const tasks = await this.prisma.task.findMany({ where: { unitId }, orderBy: { createdAt: 'asc' } });
    return tasks.map(toTaskDto);
  }

  async create(input: TaskCreateInput): Promise<TaskChange> {
    const unit = await this.prisma.unit.findUnique({ where: { id: input.unitId } });
    if (!unit) throw new BadRequestException(`Unit ${input.unitId} not found`);
    if (input.assigneeId) await this.assertAssignee(input.assigneeId);
    const task = await this.prisma.task.create({
      data: {
        unitId: input.unitId,
        title: input.title,
        status: input.status ?? 'TODO',
        assigneeId: input.assigneeId ?? null,
        link: input.link ?? null,
      },
    });
    return { task: toTaskDto(task), roomId: unit.roomId };
  }

  async patch(id: string, input: TaskPatchInput): Promise<TaskChange> {
    const existing = await this.prisma.task.findUnique({ where: { id }, include: { unit: true } });
    if (!existing) throw new NotFoundException(`Task ${id} not found`);
    if (input.assigneeId) await this.assertAssignee(input.assigneeId);
    const task = await this.prisma.task.update({ where: { id }, data: input });
    return { task: toTaskDto(task), roomId: existing.unit.roomId };
  }

  private async assertAssignee(memberId: string): Promise<void> {
    const m = await this.prisma.member.findUnique({ where: { id: memberId }, select: { id: true } });
    if (!m) throw new BadRequestException(`Member ${memberId} not found`);
  }
}
