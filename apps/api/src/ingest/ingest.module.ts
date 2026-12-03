import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { SessionsModule } from '../sessions/sessions.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';
import { IngestController } from './ingest.controller';
import { IngestService } from './ingest.service';

@Module({
  // A busy Claude Code session emits ~2 events per tool call; 600/min per IP is generous but bounded.
  imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 600 }]), SessionsModule, WorkspacesModule],
  controllers: [IngestController],
  providers: [IngestService],
})
export class IngestModule {}
