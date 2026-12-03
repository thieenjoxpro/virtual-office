import { Controller, Get, Param } from '@nestjs/common';
import type { RoomDto, RoomSnapshot } from '@vo/shared';
import { RoomsService } from './rooms.service';

@Controller('rooms')
export class RoomsController {
  constructor(private readonly rooms: RoomsService) {}

  @Get()
  list(): Promise<RoomDto[]> {
    return this.rooms.list();
  }

  @Get(':id/snapshot')
  snapshot(@Param('id') id: string): Promise<RoomSnapshot> {
    return this.rooms.snapshot(id);
  }
}
