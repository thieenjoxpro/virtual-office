import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller';
import { SessionsService } from './sessions.service';
import { IdleJob } from './idle.job';

@Module({
  controllers: [SessionsController],
  providers: [SessionsService, IdleJob],
  exports: [SessionsService],
})
export class SessionsModule {}
