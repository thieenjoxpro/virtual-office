import { create } from 'zustand';
import { arrangeOpenSessions } from '@vo/shared';
import type {
  EventDto,
  MemberDto,
  MemberStatusPayload,
  RoomDto,
  RoomSnapshot,
  SessionEventPayload,
  TaskDto,
  UnitDto,
} from '@vo/shared';

export type ConnectionState = 'connecting' | 'connected' | 'disconnected';
export type LoadState = 'idle' | 'loading' | 'ready' | 'error';
export type Panel = { type: 'member'; memberId: string } | { type: 'board'; unitId: string } | null;

const FEED_SIZE = 30;
const MEMBER_EVENTS = 10;

export interface OfficeState {
  loadState: LoadState;
  error: string | null;
  connection: ConnectionState;
  room: RoomDto | null;
  units: Record<string, UnitDto>;
  members: Record<string, MemberDto>;
  tasks: Record<string, TaskDto>;
  layout: RoomSnapshot['layout'];
  /** Newest first. */
  feed: EventDto[];
  /** Offset between server and client clocks (ms), for durations. */
  clockSkew: number;

  // UI
  panel: Panel;
  /** Panel was opened from the dashboard → closing it returns there. */
  panelFromDashboard: boolean;
  dashboard: boolean;
  unitFilter: string | null;
  soundOn: boolean;
  /** Camera pan request (nonce makes repeated requests distinct). */
  focus: { memberId: string; nonce: number } | null;
  player: { x: number; y: number };

  // actions
  setLoading(): void;
  setError(error: string): void;
  setConnection(c: ConnectionState): void;
  loadSnapshot(s: RoomSnapshot): void;
  applyMemberStatus(p: MemberStatusPayload): void;
  applySessionEvent(p: SessionEventPayload): void;
  applyTask(task: TaskDto): void;
  openPanel(panel: Panel): void;
  closePanel(): void;
  toggleDashboard(force?: boolean): void;
  setUnitFilter(unitId: string | null): void;
  toggleSound(): void;
  focusMember(memberId: string): void;
  setPlayer(x: number, y: number): void;
}

const byId = <T extends { id: string }>(list: T[]): Record<string, T> =>
  Object.fromEntries(list.map((x) => [x.id, x]));

export const useOfficeStore = create<OfficeState>()((set) => ({
  loadState: 'idle',
  error: null,
  connection: 'connecting',
  room: null,
  units: {},
  members: {},
  tasks: {},
  layout: { mapW: 34, mapH: 11, lobby: { x: 2, y: 2, w: 30, h: 7 }, spawn: { x: 17, y: 5 } },
  feed: [],
  clockSkew: 0,
  panel: null,
  panelFromDashboard: false,
  dashboard: false,
  unitFilter: null,
  soundOn: localStorage.getItem('vo:sound') !== 'off',
  focus: null,
  player: { x: 0, y: 0 },

  setLoading: () => set((s) => ({ loadState: s.loadState === 'ready' ? 'ready' : 'loading', error: null })),
  setError: (error) => set({ loadState: 'error', error }),
  setConnection: (connection) => set({ connection }),

  loadSnapshot: (snap) =>
    set({
      loadState: 'ready',
      error: null,
      room: snap.room,
      units: byId(snap.units),
      members: byId(snap.members),
      tasks: byId(snap.tasks),
      layout: snap.layout,
      feed: snap.recentEvents,
      clockSkew: Date.parse(snap.serverTime) - Date.now(),
    }),

  applyMemberStatus: (p) =>
    set((s) => {
      const m = s.members[p.memberId];
      if (!m) return {};
      // Parallel sessions: replace / drop this one, keep the others, re-pick the most urgent.
      const others = m.openSessions.filter((x) => x.id !== p.sessionId);
      const next = arrangeOpenSessions(p.session ? [...others, p.session] : others);
      return { members: { ...s.members, [m.id]: { ...m, ...next } } };
    }),

  applySessionEvent: ({ event }) =>
    set((s) => {
      if (s.feed.some((e) => e.id === event.id)) return {};
      const m = s.members[event.memberId];
      const members = m
        ? { ...s.members, [m.id]: { ...m, recentEvents: [event, ...m.recentEvents].slice(0, MEMBER_EVENTS) } }
        : s.members;
      return { feed: [event, ...s.feed].slice(0, FEED_SIZE), members };
    }),

  applyTask: (task) => set((s) => ({ tasks: { ...s.tasks, [task.id]: task } })),

  openPanel: (panel) => set((s) => ({ panel, panelFromDashboard: s.dashboard, dashboard: false })),
  closePanel: () =>
    set((s) => (s.panel ? { panel: null, dashboard: s.panelFromDashboard, panelFromDashboard: false } : {})),
  toggleDashboard: (force) =>
    set((s) => ({ dashboard: force ?? !s.dashboard, panel: null, panelFromDashboard: false })),
  setUnitFilter: (unitFilter) => set({ unitFilter }),
  toggleSound: () =>
    set((s) => {
      localStorage.setItem('vo:sound', s.soundOn ? 'off' : 'on');
      return { soundOn: !s.soundOn };
    }),
  focusMember: (memberId) =>
    set((s) => ({ focus: { memberId, nonce: (s.focus?.nonce ?? 0) + 1 }, dashboard: false })),
  setPlayer: (x, y) => set({ player: { x, y } }),
}));

/** True while any overlay owns the keyboard (player controls locked). */
export const selectControlsLocked = (s: OfficeState): boolean => s.panel !== null || s.dashboard;

// Dev-only handle for debugging / e2e scripts (stripped from production builds).
if (import.meta.env.DEV) (window as unknown as { __office: typeof useOfficeStore }).__office = useOfficeStore;
