import { useEffect } from 'react';
import { GameCanvas } from './game/GameCanvas';
import { gameBus } from './game/gameBus';
import { API_URL } from './lib/api';
import { startRealtime } from './lib/realtime';
import { useOfficeStore } from './store/officeStore';
import { TopBar } from './ui/TopBar';
import { ActivityFeed } from './ui/ActivityFeed';
import { Minimap } from './ui/Minimap';
import { MemberPanel } from './ui/MemberPanel';
import { UnitBoardPanel } from './ui/UnitBoardPanel';
import { Dashboard } from './ui/Dashboard';
import { ConnectionBanner } from './ui/ConnectionBanner';

const isFormField = (el: Element | null) =>
  !!el &&
  (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement);

export function App() {
  const loadState = useOfficeStore((s) => s.loadState);
  const error = useOfficeStore((s) => s.error);
  const panel = useOfficeStore((s) => s.panel);
  const dashboard = useOfficeStore((s) => s.dashboard);
  const hasUnits = useOfficeStore((s) => Object.keys(s.units).length > 0);

  useEffect(() => startRealtime(), []);

  useEffect(() => {
    const { openPanel } = useOfficeStore.getState();
    const offs = [
      gameBus.on('interact:member', ({ memberId }) => openPanel({ type: 'member', memberId })),
      gameBus.on('interact:board', ({ unitId }) => openPanel({ type: 'board', unitId })),
    ];
    const onKey = (e: KeyboardEvent) => {
      const s = useOfficeStore.getState();
      if (e.key === 'Escape') {
        if (s.panel) s.closePanel();
        else if (s.dashboard) s.toggleDashboard(false);
      } else if (
        e.key === 'Tab' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !s.panel &&
        !isFormField(document.activeElement)
      ) {
        // Tab switches office ⇄ dashboard (inside panels Tab keeps its normal focus behaviour).
        e.preventDefault();
        s.toggleDashboard();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      offs.forEach((off) => off());
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // Leaving the dashboard: give the keyboard back to the game canvas.
  useEffect(() => {
    if (!dashboard && !panel && document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }, [dashboard, panel]);

  if (loadState === 'error') {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div className="max-w-md">
          <p className="text-lg font-semibold text-red-400">Không tải được văn phòng</p>
          <p className="mt-2 text-sm text-slate-300">{error}</p>
          <p className="mt-2 text-xs text-slate-500">
            API: <code>{API_URL}</code> — kiểm tra <code>pnpm dev</code> đang chạy và đã{' '}
            <code>pnpm db:seed</code>.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 rounded bg-sky-600 px-4 py-1.5 text-sm font-medium hover:bg-sky-500"
          >
            Thử lại
          </button>
        </div>
      </div>
    );
  }
  if (loadState !== 'ready') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-slate-400" role="status">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-slate-600 border-t-sky-400" />
        Đang tải văn phòng…
      </div>
    );
  }
  if (!hasUnits) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-slate-400">
        Văn phòng chưa có phòng ban nào. Chạy <code className="mx-1 text-slate-200">pnpm db:seed</code> hoặc
        thêm Unit.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <GameCanvas />
      <TopBar />
      {!dashboard && <ActivityFeed />}
      {!dashboard && <Minimap />}
      {dashboard && <Dashboard />}
      <ConnectionBanner />
      {panel?.type === 'member' && <MemberPanel memberId={panel.memberId} />}
      {panel?.type === 'board' && <UnitBoardPanel unitId={panel.unitId} />}
    </div>
  );
}
