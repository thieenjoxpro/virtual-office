import { useOfficeStore } from '../store/officeStore';

/** Shown while the socket is down; data on screen may be stale until it reconnects (snapshot refetch). */
export function ConnectionBanner() {
  const connection = useOfficeStore((s) => s.connection);
  if (connection === 'connected') return null;
  return (
    <div
      role="alert"
      className="absolute left-1/2 top-14 z-40 -translate-x-1/2 rounded-full bg-amber-500/90 px-4 py-1 text-xs font-medium text-slate-900 shadow"
    >
      {connection === 'disconnected' ? 'Mất kết nối realtime — đang thử lại…' : 'Đang kết nối lại…'} Dữ liệu
      có thể chưa mới nhất.
    </div>
  );
}
