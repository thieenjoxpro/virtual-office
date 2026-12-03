/**
 * Prints realtime events of a room. Usage: pnpm --filter @vo/api socket:watch [roomId]
 * (defaults to the first room). Handy next to `pnpm hook:test`.
 */
import { io } from 'socket.io-client';
import { SOCKET_NAMESPACE, SocketEvents, type RoomDto } from '@vo/shared';

const api = process.env.VITE_API_URL ?? 'http://localhost:3001';

async function main(): Promise<void> {
  const roomId = process.argv[2] ?? ((await (await fetch(`${api}/api/rooms`)).json()) as RoomDto[])[0]?.id;
  if (!roomId) throw new Error('No room — run pnpm db:seed');
  const socket = io(`${api}${SOCKET_NAMESPACE}`, { transports: ['websocket'] });
  socket.on('connect', () => socket.emit(SocketEvents.join, { roomId }));
  socket.on(SocketEvents.joined, () =>
    console.log(`joined room ${roomId} — waiting for events (Ctrl+C to quit)`),
  );
  for (const ev of [SocketEvents.memberStatus, SocketEvents.sessionEvent, SocketEvents.taskUpdated]) {
    socket.on(ev, (payload: unknown) => console.log(ev, JSON.stringify(payload)));
  }
}

void main();
