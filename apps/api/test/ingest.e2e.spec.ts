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
import { PrismaService } from '../src/prisma/prisma.service';
import { SessionsService } from '../src/sessions/sessions.service';
import { ABANDONED_AFTER_MS } from '../src/sessions/idle.job';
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

const snapshot = async () =>
  (await (await fetch(`${base}/api/rooms/${roomId}/snapshot`)).json()) as RoomSnapshot;
const deskOf = (snap: RoomSnapshot, externalId: string) =>
  snap.members.find((m) => m.openSessions.some((s) => s.externalId === externalId));

describe('worktree → desk assignment', () => {
  const machine = `e2e-machine-${Date.now()}`;
  const send = (sessionId: string, hookEvent: string, extra: object = {}) =>
    post('/ingest/claude-code', { memberKey: machine, hookEvent, sessionId, ...extra });

  it('binds a new worktree to a free DEV desk and keeps it there', async () => {
    const changed = next<{ roomId: string }>(SocketEvents.officeChanged);
    const s1 = `e2e-wt1-a-${Date.now()}`;
    const r = await send(s1, 'SessionStart', { project: 'e2e-proj', worktree: 'wt1', branch: 'feat/x' });
    expect(r.status).toBe(202);
    await changed;
    let snap = await snapshot();
    const desk = deskOf(snap, s1)!;
    const dev = snap.units.find((u) => u.code === 'DEV')!;
    expect(desk.unitId).toBe(dev.id);
    expect(desk.bindings.map((b) => `${b.project}/${b.worktree}`)).toContain('e2e-proj/wt1');
    const sess = desk.openSessions.find((s) => s.externalId === s1)!;
    expect(sess.workspace).toBe('e2e-proj/wt1');
    expect(sess.branch).toBe('feat/x');

    // Second session in the same worktree (Orca tab) → same desk; another worktree → another desk.
    const s2 = `e2e-wt1-b-${Date.now()}`;
    const s3 = `e2e-wt2-${Date.now()}`;
    await send(s2, 'SessionStart', { project: 'e2e-proj', worktree: 'wt1' });
    await send(s3, 'SessionStart', { cwd: 'C:\\Users\\x\\orca\\workspaces\\e2e-proj\\wt2\\src' });
    snap = await snapshot();
    expect(deskOf(snap, s2)?.id).toBe(desk.id);
    const desk3 = deskOf(snap, s3)!;
    expect(desk3.id).not.toBe(desk.id);
    expect(desk3.bindings.map((b) => b.worktree)).toContain('wt2');

    // Desk coordinates come from the computed layout and stay inside the map.
    for (const m of snap.members) {
      expect(m.deskX).toBeGreaterThan(0);
      expect(m.deskY).toBeLessThan(snap.layout.mapH);
    }

    // Reassign wt2 to the first desk: its open session moves along.
    const binding = desk3.bindings.find((b) => b.worktree === 'wt2')!;
    const moved = await fetch(`${base}/api/bindings/${binding.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ memberId: desk.id }),
    });
    expect(moved.status).toBe(200);
    expect(deskOf(await snapshot(), s3)?.id).toBe(desk.id);

    for (const s of [s1, s2, s3]) await send(s, 'SessionEnd');
  });

  it('closes abandoned sessions so their desk becomes free again', async () => {
    const id = `e2e-abandoned-${Date.now()}`;
    await send(id, 'SessionStart', { project: 'e2e-proj', worktree: 'wt-abandoned' });
    await send(id, 'PreToolUse', { toolName: 'Edit', toolInput: { file_path: '/x.ts' } });
    const prisma = app.get(PrismaService);
    await prisma.session.updateMany({
      where: { externalId: id },
      data: { lastEventAt: new Date(Date.now() - 3 * 60 * 60_000) },
    });
    expect(await app.get(SessionsService).closeAbandonedSessions(ABANDONED_AFTER_MS)).toBeGreaterThan(0);
    expect(deskOf(await snapshot(), id)).toBeUndefined();
  });

  it('accepts the installer connection test without storing anything', async () => {
    const id = `install-check-${Date.now()}`;
    expect((await send(id, 'SessionStart', { cwd: 'install-check' })).status).toBe(202);
    expect(deskOf(await snapshot(), id)).toBeUndefined();
  });
});

describe('ingest → realtime', () => {
  it('keeps parallel sessions of one member open and shows the most urgent', async () => {
    const a = `e2e-par-a-${Date.now()}`;
    const b = `e2e-par-b-${Date.now()}`;
    // memberKey equal to a staff hookKey → always that desk.
    const send = (sessionId: string, hookEvent: string, extra: object = {}) =>
      post('/ingest/claude-code', { memberKey: 'sang-pham', hookEvent, sessionId, ...extra });
    await send(a, 'SessionStart');
    await send(a, 'PreToolUse', { toolName: 'Edit', toolInput: { file_path: '/x.ts' } });
    await send(b, 'SessionStart', { cwd: 'D:\\work\\repo-wt2' });
    await send(b, 'Notification');
    const snap = await snapshot();
    const sang = deskOf(snap, a)!;
    expect(sang.name).toBe('Sang Phạm');
    const mine = sang.openSessions.filter((s) => s.externalId === a || s.externalId === b);
    expect(mine.map((s) => s.status)).toEqual(['WAITING_INPUT', 'CODING']);
    expect(sang.activeSession?.status).toBe('WAITING_INPUT');
    await send(a, 'SessionEnd');
    await send(b, 'SessionEnd');
  });

  it('rejects bad token', async () => {
    expect((await post('/ingest/claude-code', {}, 'nope')).status).toBe(401);
  });

  it('400 for an invalid payload', async () => {
    const r = await post('/ingest/claude-code', { memberKey: '', hookEvent: 'Stop', sessionId: 'x' });
    expect(r.status).toBe(400);
  });

  it('creates session, derives status and broadcasts', async () => {
    const sessionId = `e2e-${Date.now()}`;
    const status = next<MemberStatusPayload>(SocketEvents.memberStatus, (p) => p.status === 'TESTING');
    const evt = next<SessionEventPayload>(SocketEvents.sessionEvent, (p) => p.event.type === 'PreToolUse');

    expect(
      (await post('/ingest/claude-code', { memberKey: 'kieu-duyen', hookEvent: 'SessionStart', sessionId }))
        .status,
    ).toBe(202);
    const r = await post('/ingest/claude-code', {
      memberKey: 'kieu-duyen',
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
    await post('/ingest/claude-code', { memberKey: 'kieu-duyen', hookEvent: 'SessionEnd', sessionId });
    expect((await end).session).toBeNull();
  });
});
