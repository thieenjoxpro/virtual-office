import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { HealthModule } from './health/health.module';
import { PrismaModule } from './prisma/prisma.module';
import { RealtimeModule } from './realtime/realtime.module';
import { RoomsModule } from './rooms/rooms.module';
import { UnitsModule } from './units/units.module';
import { MembersModule } from './members/members.module';
import { TasksModule } from './tasks/tasks.module';
import { SessionsModule } from './sessions/sessions.module';
import { IngestModule } from './ingest/ingest.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    RealtimeModule,
    HealthModule,
    RoomsModule,
    UnitsModule,
    MembersModule,
    TasksModule,
    SessionsModule,
    IngestModule,
  ],
})
export class AppModule {}
