import { Body, Controller, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  EventsQuerySchema,
  ManualStartSchema,
  SessionPatchSchema,
  type EventsQuery,
  type ManualStartInput,
  type SessionDetail,
  type SessionDto,
  type SessionPatchInput,
} from '@vo/shared';
import { ZodPipe } from '../common/zod.pipe';
import { SessionsService } from './sessions.service';

@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessions: SessionsService) {}

  @Post('manual/start')
  start(@Body(new ZodPipe(ManualStartSchema)) body: ManualStartInput): Promise<SessionDto> {
    return this.sessions.manualStart(body);
  }

  @Get(':id')
  get(
    @Param('id') id: string,
    @Query(new ZodPipe(EventsQuerySchema)) query: EventsQuery,
  ): Promise<SessionDetail> {
    return this.sessions.get(id, query);
  }

  @Post(':id/stop')
  @HttpCode(200)
  stop(@Param('id') id: string): Promise<SessionDto> {
    return this.sessions.stop(id);
  }

  @Patch(':id')
  patch(
    @Param('id') id: string,
    @Body(new ZodPipe(SessionPatchSchema)) body: SessionPatchInput,
  ): Promise<SessionDto> {
    return this.sessions.assignTask(id, body.taskId);
  }
}
