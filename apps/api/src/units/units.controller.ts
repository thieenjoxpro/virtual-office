import { Controller, Get, Param } from '@nestjs/common';
import type { TaskDto } from '@vo/shared';
import { TasksService } from '../tasks/tasks.service';

@Controller('units')
export class UnitsController {
  constructor(private readonly tasks: TasksService) {}

  @Get(':id/tasks')
  tasksOf(@Param('id') id: string): Promise<TaskDto[]> {
    return this.tasks.listByUnit(id);
  }
}
