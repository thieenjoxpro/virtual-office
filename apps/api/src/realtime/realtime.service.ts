import { Injectable, Logger } from '@nestjs/common';
import type { Namespace } from 'socket.io';
import {
  SocketEvents,
  socketRoom,
  type MemberStatusPayload,
  type SessionEventPayload,
  type TaskDto,
  type TaskUpdatedPayload,
} from '@vo/shared';

/** Thin publisher over the `/office` namespace; the gateway attaches the server on init. */
@Injectable()
export class RealtimeService {
  private readonly logger = new Logger(RealtimeService.name);
  private ns: Namespace | null = null;

  attach(ns: Namespace): void {
    this.ns = ns;
  }

  memberStatus(roomId: string, payload: MemberStatusPayload): void {
    this.emit(roomId, SocketEvents.memberStatus, payload);
  }

  sessionEvent(roomId: string, payload: SessionEventPayload): void {
    this.emit(roomId, SocketEvents.sessionEvent, payload);
  }

  taskUpdated(roomId: string, task: TaskDto): void {
    const payload: TaskUpdatedPayload = { task };
    this.emit(roomId, SocketEvents.taskUpdated, payload);
  }

  /** Desks, departments or worktree bindings changed: clients refetch the snapshot. */
  officeChanged(roomId: string): void {
    this.emit(roomId, SocketEvents.officeChanged, { roomId });
  }

  private emit(roomId: string, event: string, payload: unknown): void {
    if (!this.ns) {
      this.logger.debug(`Socket server not ready, dropping ${event}`);
      return;
    }
    this.ns.to(socketRoom(roomId)).emit(event, payload);
  }
}
