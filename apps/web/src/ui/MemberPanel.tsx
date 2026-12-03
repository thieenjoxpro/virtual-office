import { useEffect, useRef, useState } from 'react';
import { useOfficeStore } from '../store/officeStore';
import { assignSessionTask, moveWorktree, startManualSession, stopSession } from '../lib/actions';
import { cwdLabel, statusLabel } from '@vo/shared';
import { STATUS_VISUALS } from '../lib/statusVisuals';
import { formatClock, formatDuration, serverNow, useTick } from '../lib/format';
import { StatusBadge } from './StatusBadge';
import { useSessionTimeline } from './useSessionTimeline';

export function MemberPanel({ memberId }: { memberId: string }) {
  const member = useOfficeStore((s) => s.members[memberId]);
  const unit = useOfficeStore((s) => (member ? s.units[member.unitId] : undefined));
  const tasks = useOfficeStore((s) => s.tasks);
  const members = useOfficeStore((s) => s.members);
  const closePanel = useOfficeStore((s) => s.closePanel);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [startTaskId, setStartTaskId] = useState('');
  useTick(1000);

  // Parallel agents: the user can pick which open session to inspect (default: the most urgent).
  const [pickedSessionId, setPickedSessionId] = useState<string | null>(null);
  const session = member?.openSessions.find((x) => x.id === pickedSessionId) ?? member?.activeSession ?? null;
  const timelineSessionId = session?.id ?? member?.recentEvents[0]?.sessionId ?? null;
  const timeline = useSessionTimeline(timelineSessionId);

  const sentinel = useRef<HTMLLIElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries[0]?.isIntersecting && timeline.loadMore());
    io.observe(el);
    return () => io.disconnect();
  }, [timeline]);

  if (!member || !unit) return null;
  const moveTargets = Object.values(members).filter((m) => m.id !== member.id);
  const unitTasks = Object.values(tasks).filter((t) => t.unitId === unit.id && t.status !== 'DONE');
  const sessionTask = session?.taskId ? tasks[session.taskId] : undefined;
  const taskOptions =
    sessionTask && !unitTasks.includes(sessionTask) ? [sessionTask, ...unitTasks] : unitTasks;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      role="dialog"
      aria-label={`Chi tiết ${member.name}`}
      className="absolute bottom-2 right-2 top-14 z-30 flex w-[420px] max-w-[calc(100%-1rem)] flex-col rounded-lg border border-slate-600 bg-slate-900 shadow-2xl"
    >
      <header className="flex items-start gap-3 border-b border-slate-700 p-3">
        <div
          className="flex h-10 w-10 items-center justify-center rounded-full text-xl"
          style={{ backgroundColor: `${unit.color}33` }}
        >
          {member.kind === 'AI_AGENT' ? '🤖' : '🧑'}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">{member.name}</h2>
          <p className="text-xs text-slate-400">
            <span style={{ color: unit.color }}>{unit.name}</span>
            {member.title && <> · {member.title}</>}
            {member.auto && <span className="ml-1 rounded bg-slate-800 px-1 text-[10px]">bàn tự tạo</span>}
          </p>
        </div>
        <button
          type="button"
          onClick={closePanel}
          className="rounded px-2 text-slate-400 hover:bg-slate-800"
          aria-label="Đóng (Esc)"
        >
          ✕
        </button>
      </header>

      <div className="space-y-3 border-b border-slate-700 p-3 text-sm">
        {member.openSessions.length > 1 && (
          <div role="tablist" aria-label="Các session đang chạy" className="flex flex-wrap gap-1">
            {member.openSessions.map((x, i) => {
              const color = STATUS_VISUALS[x.status].color;
              const selected = x.id === session?.id;
              return (
                <button
                  key={x.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setPickedSessionId(x.id)}
                  title={[x.workspace, x.branch, x.cwd].filter(Boolean).join(' · ') || undefined}
                  className={`max-w-[12rem] truncate rounded border px-2 py-0.5 text-[11px] ${selected ? 'bg-slate-700' : 'bg-slate-800/60 hover:bg-slate-800'}`}
                  style={{ borderColor: color }}
                >
                  <span style={{ color }}>●</span>{' '}
                  {x.workspace?.split('/').pop() ?? cwdLabel(x.cwd) ?? `Session ${i + 1}`} ·{' '}
                  {statusLabel(x.status, unit.code)}
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-center gap-2">
          <StatusBadge status={session?.status} unitCode={unit.code} />
          {session && (
            <span className="text-xs text-slate-400">
              {session.source === 'MANUAL'
                ? 'Thủ công'
                : session.source === 'CLAUDE_CODE'
                  ? 'Claude Code'
                  : session.source}{' '}
              · {formatDuration(serverNow() - Date.parse(session.startedAt))}
            </span>
          )}
        </div>
        {(session?.workspace || session?.branch) && (
          <p className="truncate text-xs text-slate-300">
            {session.workspace && <span>📁 {session.workspace}</span>}
            {session.branch && <span className="ml-2 font-mono text-slate-400">⎇ {session.branch}</span>}
          </p>
        )}
        {session?.cwd && (
          <p className="truncate font-mono text-[11px] text-slate-500" title={session.cwd}>
            {session.cwd}
          </p>
        )}

        {member.bindings.length > 0 && (
          <div>
            <span className="mb-1 block text-xs text-slate-400">Worktree của bàn này</span>
            <ul className="space-y-1">
              {member.bindings.map((b) => (
                <li key={b.id} className="flex items-center gap-2 text-xs">
                  <span className="min-w-0 flex-1 truncate" title={`${b.project}/${b.worktree}`}>
                    <span className="text-slate-500">{b.project}/</span>
                    <span className="text-slate-200">{b.worktree}</span>
                  </span>
                  <select
                    aria-label={`Chuyển ${b.worktree} sang bàn khác`}
                    className="rounded border border-slate-600 bg-slate-800 px-1 py-0.5 text-[11px]"
                    value=""
                    disabled={busy}
                    onChange={(e) => e.target.value && void run(() => moveWorktree(b.id, e.target.value))}
                  >
                    <option value="">Chuyển sang…</option>
                    {moveTargets.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.title ? ` (${m.title})` : ''}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          </div>
        )}

        {session ? (
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Task đang làm</span>
            <select
              className="w-full rounded border border-slate-600 bg-slate-800 px-2 py-1 text-sm"
              value={session.taskId ?? ''}
              disabled={busy}
              onChange={(e) => void run(() => assignSessionTask(session.id, e.target.value || null))}
            >
              <option value="">— Chưa gán task —</option>
              {taskOptions.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <label className="block">
            <span className="mb-1 block text-xs text-slate-400">Task (tuỳ chọn) khi bắt đầu</span>
            <select
              className="w-full rounded border border-slate-600 bg-slate-800 px-2 py-1 text-sm"
              value={startTaskId}
              onChange={(e) => setStartTaskId(e.target.value)}
            >
              <option value="">— Không gán —</option>
              {unitTasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex gap-2">
          {!session && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => startManualSession(member.id, startTaskId || undefined))}
              className="rounded bg-emerald-600 px-3 py-1 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50"
            >
              ▶ Start
            </button>
          )}
          {session?.source === 'MANUAL' && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run(() => stopSession(session.id))}
              className="rounded bg-red-600 px-3 py-1 text-sm font-medium hover:bg-red-500 disabled:opacity-50"
            >
              ■ Stop
            </button>
          )}
          {session && session.source !== 'MANUAL' && (
            <p className="text-xs text-slate-500">Session do Claude Code hook quản lý.</p>
          )}
        </div>
        {error && <p className="rounded bg-red-900/40 px-2 py-1 text-xs text-red-300">{error}</p>}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        <h3 className="px-3 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
          Timeline {session ? '' : '(session gần nhất)'}
        </h3>
        <ol className="flex-1 overflow-y-auto px-3 py-2">
          {!timelineSessionId && <li className="text-xs text-slate-500">Chưa có session nào.</li>}
          {timeline.events.map((e) => (
            <li key={e.id} className="relative border-l border-slate-700 pb-2 pl-3">
              <span className="absolute -left-[4px] top-1.5 h-2 w-2 rounded-full bg-slate-500" />
              <div className="flex gap-2 text-[11px] text-slate-500">
                <span className="font-mono">{formatClock(e.createdAt)}</span>
                <span>{e.type}</span>
              </div>
              <div className="break-words text-xs text-slate-200">{e.summary}</div>
            </li>
          ))}
          <li ref={sentinel} className="py-1 text-center text-[11px] text-slate-500">
            {timeline.loading
              ? 'Đang tải…'
              : timeline.error
                ? `Lỗi: ${timeline.error}`
                : timeline.done
                  ? ''
                  : '…'}
          </li>
        </ol>
      </div>
    </section>
  );
}
