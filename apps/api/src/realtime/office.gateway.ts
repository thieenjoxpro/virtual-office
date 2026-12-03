import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { JoinRoomSchema, SOCKET_NAMESPACE, SocketEvents, socketRoom } from '@vo/shared';
import { env } from '../env';
import { RealtimeService } from './realtime.service';

@WebSocketGateway({
  namespace: SOCKET_NAMESPACE,
  cors: { origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()) },
})
export class OfficeGateway implements OnGatewayInit {
  private readonly logger = new Logger(OfficeGateway.name);

  constructor(private readonly realtime: RealtimeService) {}

  afterInit(ns: Namespace): void {
    this.realtime.attach(ns);
    this.logger.log(`Socket.IO namespace ${SOCKET_NAMESPACE} ready`);
  }

  @SubscribeMessage(SocketEvents.join)
  async join(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<{ ok: boolean }> {
    const parsed = JoinRoomSchema.safeParse(body);
    if (!parsed.success) return { ok: false };
    for (const r of client.rooms) if (r.startsWith('room:')) await client.leave(r);
    await client.join(socketRoom(parsed.data.roomId));
    client.emit(SocketEvents.joined, { roomId: parsed.data.roomId });
    return { ok: true };
  }
}
