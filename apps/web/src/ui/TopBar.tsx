import { useOfficeStore } from '../store/officeStore';

const CONN: Record<string, { label: string; cls: string }> = {
  connected: { label: 'Realtime', cls: 'bg-emerald-400' },
  connecting: { label: 'Đang kết nối…', cls: 'bg-amber-400 animate-pulse' },
  disconnected: { label: 'Mất kết nối', cls: 'bg-red-500' },
};

export function TopBar() {
  const room = useOfficeStore((s) => s.room);
  const units = useOfficeStore((s) => s.units);
  const unitFilter = useOfficeStore((s) => s.unitFilter);
  const soundOn = useOfficeStore((s) => s.soundOn);
  const connection = useOfficeStore((s) => s.connection);
  const dashboard = useOfficeStore((s) => s.dashboard);
  const { setUnitFilter, toggleSound, toggleDashboard } = useOfficeStore.getState();
  const conn = CONN[connection]!;

  return (
    <header className="absolute inset-x-0 top-0 z-20 flex h-12 items-center gap-3 border-b border-slate-700 bg-slate-900/90 px-3 backdrop-blur">
      <h1 className="whitespace-nowrap text-sm font-bold text-slate-100">
        🏢 {room?.name ?? 'Virtual Office'}
      </h1>
      <nav className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto" aria-label="Lọc theo phòng ban">
        <FilterChip active={unitFilter === null} onClick={() => setUnitFilter(null)} color="#64748b">
          Tất cả
        </FilterChip>
        {Object.values(units).map((u) => (
          <FilterChip
            key={u.id}
            active={unitFilter === u.id}
            color={u.color}
            onClick={() => setUnitFilter(unitFilter === u.id ? null : u.id)}
          >
            {u.code}
          </FilterChip>
        ))}
      </nav>
      <button
        type="button"
        onClick={() => toggleDashboard()}
        className={`rounded px-2 py-1 text-xs font-medium ${dashboard ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'}`}
        title="Chuyển Dashboard (Tab)"
      >
        {dashboard ? '🎮 Văn phòng' : '📋 Dashboard'} <kbd className="ml-1 text-[10px] opacity-60">Tab</kbd>
      </button>
      <button
        type="button"
        onClick={toggleSound}
        className="rounded bg-slate-800 px-2 py-1 text-xs hover:bg-slate-700"
        aria-pressed={soundOn}
        title="Âm báo khi có người chờ input"
      >
        {soundOn ? '🔔' : '🔕'}
      </button>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-slate-300" role="status">
        <span className={`h-2 w-2 rounded-full ${conn.cls}`} />
        {conn.label}
      </span>
    </header>
  );
}

function FilterChip(props: {
  active: boolean;
  color: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      aria-pressed={props.active}
      className="whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium transition"
      style={{
        borderColor: props.color,
        backgroundColor: props.active ? props.color : 'transparent',
        color: props.active ? '#0f172a' : props.color,
      }}
    >
      {props.children}
    </button>
  );
}
