import { useState } from 'react';
import { useOfficeStore } from '../store/officeStore';
import { formatAgo, useTick } from '../lib/format';

export function ActivityFeed() {
  const feed = useOfficeStore((s) => s.feed);
  const members = useOfficeStore((s) => s.members);
  const units = useOfficeStore((s) => s.units);
  const [open, setOpen] = useState(true);
  useTick(15_000);

  return (
    <aside
      className={`absolute bottom-2 right-2 top-14 z-10 flex flex-col rounded-lg border border-slate-700 bg-slate-900/85 backdrop-blur transition-all ${open ? 'w-80' : 'w-10'}`}
      aria-label="Hoạt động gần đây"
    >
      <div className="flex items-center justify-between border-b border-slate-700 px-2 py-1.5">
        {open && <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Hoạt động</h2>}
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="rounded px-1.5 text-slate-400 hover:bg-slate-800"
          aria-label={open ? 'Thu gọn' : 'Mở rộng'}
        >
          {open ? '›' : '‹'}
        </button>
      </div>
      {open && (
        <ol className="flex-1 overflow-y-auto">
          {feed.length === 0 && <li className="p-3 text-xs text-slate-500">Chưa có hoạt động nào.</li>}
          {feed.map((e) => {
            const m = members[e.memberId];
            const unit = m ? units[m.unitId] : undefined;
            return (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => useOfficeStore.getState().focusMember(e.memberId)}
                  className="w-full border-b border-slate-800 px-2 py-1.5 text-left hover:bg-slate-800/80 focus:bg-slate-800 focus:outline-none"
                  title="Di chuyển camera tới người này"
                >
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span
                      className="h-2 w-2 shrink-0 rounded-sm"
                      style={{ backgroundColor: unit?.color ?? '#64748b' }}
                    />
                    <span className="truncate font-medium text-slate-200">{m?.name ?? 'Unknown'}</span>
                    <span className="ml-auto shrink-0 text-slate-500">{formatAgo(e.createdAt)}</span>
                  </div>
                  <div className="truncate pl-3.5 text-xs text-slate-400">{e.summary ?? e.type}</div>
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
