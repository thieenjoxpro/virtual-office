import { useEffect } from 'react';
import { GameCanvas } from './game/GameCanvas';
import { gameBus } from './game/gameBus';
import { startRealtime } from './lib/realtime';
import { useOfficeStore } from './store/officeStore';

export function App() {
  const loadState = useOfficeStore((s) => s.loadState);
  const error = useOfficeStore((s) => s.error);
  const connection = useOfficeStore((s) => s.connection);
  const panel = useOfficeStore((s) => s.panel);

  useEffect(() => startRealtime(), []);

  useEffect(() => {
    const { openPanel } = useOfficeStore.getState();
    const offs = [
      gameBus.on('interact:member', ({ memberId }) => openPanel({ type: 'member', memberId })),
      gameBus.on('interact:board', ({ unitId }) => openPanel({ type: 'board', unitId })),
    ];
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') useOfficeStore.getState().closePanel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      offs.forEach((off) => off());
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (loadState === 'error') {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center">
        <div>
          <p className="text-lg font-semibold text-red-400">Không tải được văn phòng</p>
          <p className="mt-2 text-sm text-slate-400">{error}</p>
        </div>
      </div>
    );
  }
  if (loadState !== 'ready') {
    return <div className="flex h-full items-center justify-center text-slate-400">Đang tải văn phòng…</div>;
  }

  return (
    <div className="relative h-full w-full">
      <GameCanvas />
      <div className="absolute left-2 top-2 rounded bg-slate-900/80 px-2 py-1 text-xs">
        socket: {connection}
      </div>
      {panel && (
        <div className="absolute right-2 top-12 rounded bg-slate-800 p-3 text-sm">
          {panel.type} {panel.type === 'member' ? panel.memberId : panel.unitId} (Esc)
        </div>
      )}
    </div>
  );
}
