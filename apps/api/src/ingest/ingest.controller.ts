import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { IngestClaudeCodeSchema, type IngestClaudeCodeInput } from '@vo/shared';
import { ZodPipe } from '../common/zod.pipe';
import { IngestAuthGuard } from './ingest-auth.guard';
import { IngestService } from './ingest.service';

@Controller('ingest')
@UseGuards(ThrottlerGuard, IngestAuthGuard)
export class IngestController {
  constructor(private readonly ingest: IngestService) {}

  @Post('claude-code')
  @HttpCode(202)
  async claudeCode(
    @Body(new ZodPipe(IngestClaudeCodeSchema)) body: IngestClaudeCodeInput,
  ): Promise<{ sessionId: string; status: string }> {
    const { session } = await this.ingest.ingestClaudeCode(body);
    return { sessionId: session.id, status: session.status };
  }
}
