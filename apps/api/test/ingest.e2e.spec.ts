/**
 * End-to-end: boots the Nest app against the real DB (run `pnpm db:migrate && pnpm db:seed` first),
 * posts hook events to /api/ingest/claude-code and asserts that a socket client in the room
 * receives `member:status` / `session:event`. Run with: pnpm --filter @vo/api test:e2e
 */
import 'reflect-metadata';
import '../src/env';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { NestFactory } from '@nestjs/core';
import type { INestApplication } from '@nestjs/common';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_NAMESPACE,
  SocketEvents,
  type MemberStatusPayload,
  type RoomDto,
  type RoomSnapshot,
  type SessionEventPayload,
} from '@vo/shared';
import { AppModule } from '../src/app.module';
import { env } from '../src/env';

let app: INestApplication;
let base: string;
let socket: Socket;
let roomId: string;

const post = (path: string, body: unknown, token = env.INGEST_TOKEN) =>
  fetch(`${base}/api${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

function next<T>(event: string, pred: (p: T) => boolean = () => true): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`timeout waiting for ${event}`)), 5000);
    const h = (p: T) => {
      if (!pred(p)) return;
      clearTimeout(t);
      socket.off(event, h);
      resolve(p);
    };
    socket.on(event, h);
  });
}

beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  app.setGlobalPrefix('api');
  await app.listen(0);
  base = `http://localhost:${(app.getHttpServer().address() as AddressInfo).port}`;
  roomId = ((await (await fetch(`${base}/api/rooms`)).json()) as RoomDto[])[0]!.id;
  socket = io(`${base}${SOCKET_NAMESPACE}`, { transports: ['websocket'] });
  await new Promise<void>((r) =>
    socket.once(SocketEvents.joined, () => r()).emit(SocketEvents.join, { roomId }),
  );
});

afterAll(async () => {
  socket?.close();
  await app?.close();
});

describe('ingest → realtime', () => {
  it('keeps parallel sessions of one member open and shows the most urgent', async () => {
    const a = `e2e-par-a-${Date.now()}`;
    const b = `e2e-par-b-${Date.now()}`;
    const send = (sessionId: string, hookEvent: string, extra: object = {}) =>
      post('/ingest/claude-code', { memberKey: 'binh-desktop', hookEvent, sessionId, ...extra });
    await send(a, 'SessionStart');
    await send(a, 'PreToolUse', { toolName: 'Edit', toolInput: { file_path: '/x.ts' } });
    await send(b, 'SessionStart', { cwd: 'D:\\work\\repo-wt2' });
    await send(b, 'Notification');
    const snap = (await (await fetch(`${base}/api/rooms/${roomId}/snapshot`)).json()) as RoomSnapshot;
    const binh = snap.members.find((m) => m.openSessions.some((s) => s.externalId === a))!;
    const mine = binh.openSessions.filter((s) => s.externalId === a || s.externalId === b);
    expect(mine.map((s) => s.status)).toEqual(['WAITING_INPUT', 'CODING']);
    expect(binh.activeSession?.status).toBe('WAITING_INPUT');
    await send(a, 'SessionEnd');
    await send(b, 'SessionEnd');
  });

  it('rejects bad token', async () => {
    expect((await post('/ingest/claude-code', {}, 'nope')).status).toBe(401);
  });

  it('404 for unknown member', async () => {
    const r = await post('/ingest/claude-code', { memberKey: 'nobody', hookEvent: 'Stop', sessionId: 'x' });
    expect(r.status).toBe(404);
  });

  it('creates session, derives status and broadcasts', async () => {
    const sessionId = `e2e-${Date.now()}`;
    const status = next<MemberStatusPayload>(SocketEvents.memberStatus, (p) => p.status === 'TESTING');
    const evt = next<SessionEventPayload>(SocketEvents.sessionEvent, (p) => p.event.type === 'PreToolUse');

    expect(
      (await post('/ingest/claude-code', { memberKey: 'agent-beta', hookEvent: 'SessionStart', sessionId }))
        .status,
    ).toBe(202);
    const r = await post('/ingest/claude-code', {
      memberKey: 'agent-beta',
      hookEvent: 'PreToolUse',
      sessionId,
      toolName: 'Bash',
      toolInput: { command: 'pnpm vitest', content: 'SHOULD NOT BE STORED' },
    });
    expect(r.status).toBe(202);

    const s = await status;
    expect(s.session?.externalId).toBe(sessionId);
    expect(s.summary).toBe('Bash: pnpm vitest');
    expect((await evt).event.summary).toBe('Bash: pnpm vitest');

    const snap = (await (await fetch(`${base}/api/rooms/${roomId}/snapshot`)).json()) as RoomSnapshot;
    const open = snap.members.flatMap((m) => m.openSessions).find((x) => x.externalId === sessionId);
    expect(open?.status).toBe('TESTING');

    const detail = await (await fetch(`${base}/api/sessions/${open!.id}`)).text();
    expect(detail).not.toContain('SHOULD NOT BE STORED');

    const end = next<MemberStatusPayload>(SocketEvents.memberStatus, (p) => p.status === 'DONE');
    await post('/ingest/claude-code', { memberKey: 'agent-beta', hookEvent: 'SessionEnd', sessionId });
    expect((await end).session).toBeNull();
  });
});
