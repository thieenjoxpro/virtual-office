import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_NAMESPACE,
  SocketEvents,
  type MemberStatusPayload,
  type SessionEventPayload,
  type TaskUpdatedPayload,
} from '@vo/shared';
import { api, API_URL } from './api';
import { useOfficeStore } from '../store/officeStore';
import { playTing } from './sound';

async function resolveRoomId(): Promise<string> {
  const fromEnv = (import.meta.env.VITE_ROOM_ID as string | undefined)?.trim();
  if (fromEnv) return fromEnv;
  const rooms = await api.rooms();
  if (!rooms[0]) throw new Error('No room found. Run "pnpm db:seed" first.');
  return rooms[0].id;
}

async function loadSnapshot(roomId: string): Promise<void> {
  const store = useOfficeStore.getState();
  store.setLoading();
  try {
    store.loadSnapshot(await api.snapshot(roomId));
  } catch (e) {
    // Keep showing stale data if we already had some; otherwise surface the error.
    if (useOfficeStore.getState().loadState !== 'ready') {
      store.setError(e instanceof Error ? e.message : String(e));
    }
  }
}

/**
 * Boot sequence: snapshot → socket → join. On every (re)connect we join and refetch the snapshot,
 * so events missed while offline are recovered. Returns a disposer.
 */
export function startRealtime(): () => void {
  let socket: Socket | null = null;
  let disposed = false;

  void (async () => {
    const store = useOfficeStore.getState();
    store.setLoading();
    let roomId: string;
    try {
      roomId = await resolveRoomId();
    } catch (e) {
      store.setError(e instanceof Error ? e.message : `Cannot reach API at ${API_URL}`);
      return;
    }
    await loadSnapshot(roomId);
    if (disposed) return;

    socket = io(`${API_URL}${SOCKET_NAMESPACE}`, { transports: ['websocket', 'polling'] });
    let firstConnect = true;
    socket.on('connect', () => {
      useOfficeStore.getState().setConnection('connected');
      socket?.emit(SocketEvents.join, { roomId });
      if (!firstConnect) void loadSnapshot(roomId);
      firstConnect = false;
    });
    socket.on('disconnect', () => useOfficeStore.getState().setConnection('disconnected'));
    socket.io.on('reconnect_attempt', () => useOfficeStore.getState().setConnection('connecting'));

    // New desk / department / worktree binding: refetch the snapshot (debounced, bursts are common).
    let refetch: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefetch = () => {
      if (refetch) clearTimeout(refetch);
      refetch = setTimeout(() => void loadSnapshot(roomId), 300);
    };
    socket.on(SocketEvents.officeChanged, scheduleRefetch);

    socket.on(SocketEvents.memberStatus, (p: MemberStatusPayload) => {
      const s = useOfficeStore.getState();
      if (!s.members[p.memberId]) return scheduleRefetch();
      const prev = s.members[p.memberId]?.openSessions.find((x) => x.id === p.sessionId)?.status;
      s.applyMemberStatus(p);
      if (p.status === 'WAITING_INPUT' && prev !== 'WAITING_INPUT' && s.soundOn) playTing();
    });
    socket.on(SocketEvents.sessionEvent, (p: SessionEventPayload) =>
      useOfficeStore.getState().applySessionEvent(p),
    );
    socket.on(SocketEvents.taskUpdated, (p: TaskUpdatedPayload) =>
      useOfficeStore.getState().applyTask(p.task),
    );
  })();

  return () => {
    disposed = true;
    socket?.close();
  };
}

/** Retry from scratch (used by the error screen). */
export function reloadSnapshot(): void {
  window.location.reload();
}
