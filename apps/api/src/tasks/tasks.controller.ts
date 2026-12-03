import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
import {
  TaskCreateSchema,
  TaskPatchSchema,
  type TaskCreateInput,
  type TaskDto,
  type TaskPatchInput,
} from '@vo/shared';
import { ZodPipe } from '../common/zod.pipe';
import { TasksService } from './tasks.service';
import { RealtimeService } from '../realtime/realtime.service';

@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly realtime: RealtimeService,
  ) {}

  @Post()
  async create(@Body(new ZodPipe(TaskCreateSchema)) body: TaskCreateInput): Promise<TaskDto> {
    const change = await this.tasks.create(body);
    this.realtime.taskUpdated(change.roomId, change.task);
    return change.task;
  }

  @Patch(':id')
  async patch(
    @Param('id') id: string,
    @Body(new ZodPipe(TaskPatchSchema)) body: TaskPatchInput,
  ): Promise<TaskDto> {
    const change = await this.tasks.patch(id, body);
    this.realtime.taskUpdated(change.roomId, change.task);
    return change.task;
  }
}
