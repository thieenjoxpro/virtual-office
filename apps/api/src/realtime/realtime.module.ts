import { Global, Module } from '@nestjs/common';
import { OfficeGateway } from './office.gateway';
import { RealtimeService } from './realtime.service';

@Global()
@Module({ providers: [RealtimeService, OfficeGateway], exports: [RealtimeService] })
export class RealtimeModule {}
