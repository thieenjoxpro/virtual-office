import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { MemberDto } from '@vo/shared';
import { useOfficeStore } from '../store/officeStore';
import { formatAgo, formatDuration, serverNow, useTick } from '../lib/format';
import { StatusBadge } from './StatusBadge';

const lastActivity = (m: MemberDto): string | null =>
  m.openSessions
    .map((x) => x.lastEventAt)
    .sort()
    .pop() ??
  m.recentEvents[0]?.createdAt ??
  null;

/** Longest-running open session (parallel agents keep the member "on" since the first one started). */
const firstStart = (m: MemberDto): number | null => {
  const starts = m.openSessions.map((x) => Date.parse(x.startedAt));
  return starts.length ? Math.min(...starts) : null;
};

/**
 * Keyboard-first alternative to the game: every member grouped by unit.
 * ↑/↓ (or j/k) move between rows, Home/End jump, ←/→ cycle the unit filter,
 * Enter opens the member panel (Esc returns here), Tab returns to the office.
 */
export function Dashboard() {
  const units = useOfficeStore((s) => s.units);
  const members = useOfficeStore((s) => s.members);
  const tasks = useOfficeStore((s) => s.tasks);
  const unitFilter = useOfficeStore((s) => s.unitFilter);
  const [active, setActive] = useState(0);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  useTick(5000);

  const unitList = useMemo(() => Object.values(units), [units]);
  const groups = useMemo(
    () =>
      unitList
        .filter((u) => !unitFilter || u.id === unitFilter)
        .map((u) => ({
          unit: u,
          // Snapshot order = floor plan order (staff first, then auto desks).
          members: Object.values(members).filter((m) => m.unitId === u.id),
        })),
    [unitList, members, unitFilter],
  );
  const flat = groups.flatMap((g) => g.members);

  useEffect(() => {
    rowRefs.current[Math.min(active, flat.length - 1)]?.focus();
  }, [active, flat.length]);

  const onKeyDown = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const last = flat.length - 1;
    const { setUnitFilter, openPanel } = useOfficeStore.getState();
    const cycle = (dir: number) => {
      const ids = [null, ...unitList.map((u) => u.id)];
      const i = ids.indexOf(unitFilter);
      setUnitFilter(ids[(i + dir + ids.length) % ids.length] ?? null);
      setActive(0);
    };
    switch (e.key) {
      case 'ArrowDown':
      case 'j':
        setActive((a) => Math.min(last, a + 1));
        break;
      case 'ArrowUp':
      case 'k':
        setActive((a) => Math.max(0, a - 1));
        break;
      case 'Home':
        setActive(0);
        break;
      case 'End':
        setActive(last);
        break;
      case 'ArrowRight':
        cycle(1);
        break;
      case 'ArrowLeft':
        cycle(-1);
        break;
      case 'Enter':
      case ' ': {
        const m = flat[active];
        if (m) openPanel({ type: 'member', memberId: m.id });
        break;
      }
      default:
        return;
    }
    e.preventDefault();
  };

  let rowIndex = -1;
  return (
    <section
      aria-label="Dashboard"
      className="absolute inset-0 top-12 z-20 overflow-y-auto bg-slate-950/95 p-4"
    >
      <div className="mx-auto max-w-6xl">
        <p className="mb-3 text-xs text-slate-400">
          <kbd className="rounded bg-slate-800 px-1">↑</kbd>/
          <kbd className="rounded bg-slate-800 px-1">↓</kbd> chọn ·{' '}
          <kbd className="rounded bg-slate-800 px-1">←</kbd>/
          <kbd className="rounded bg-slate-800 px-1">→</kbd> lọc phòng ban ·{' '}
          <kbd className="rounded bg-slate-800 px-1">Enter</kbd> chi tiết ·{' '}
          <kbd className="rounded bg-slate-800 px-1">Tab</kbd> về văn phòng
        </p>
        {groups.length === 0 && <p className="text-slate-400">Chưa có phòng ban nào.</p>}
        <table className="w-full border-separate border-spacing-0 text-sm">
          <thead className="sticky top-0 bg-slate-950 text-left text-xs uppercase tracking-wide text-slate-400">
            <tr>
              <th className="py-2 pl-2">Thành viên</th>
              <th>Trạng thái</th>
              <th>Task</th>
              <th>Hoạt động cuối</th>
              <th className="pr-2 text-right">Thời lượng</th>
            </tr>
          </thead>
          <tbody onKeyDown={onKeyDown}>
            {groups.map(({ unit, members: list }) => (
              <UnitRows key={unit.id} label={unit.name} code={unit.code} color={unit.color} list={list}>
                {list.map((m) => {
                  rowIndex += 1;
                  const i = rowIndex;
                  const session = m.activeSession;
                  const task = session?.taskId ? tasks[session.taskId] : undefined;
                  const last = lastActivity(m);
                  return (
                    <tr
                      key={m.id}
                      ref={(el) => {
                        rowRefs.current[i] = el;
                      }}
                      tabIndex={i === active ? 0 : -1}
                      onClick={() => useOfficeStore.getState().openPanel({ type: 'member', memberId: m.id })}
                      onFocus={() => setActive(i)}
                      aria-selected={i === active}
                      className="cursor-pointer outline-none hover:bg-slate-800/60 focus:bg-sky-900/40 focus:ring-1 focus:ring-inset focus:ring-sky-500"
                    >
                      <td className="border-b border-slate-800 py-2 pl-2">
                        <span className="mr-2">{m.kind === 'AI_AGENT' ? '🤖' : '🧑'}</span>
                        {m.name}
                        {m.title && <span className="ml-1.5 text-xs text-slate-500">{m.title}</span>}
                        {m.bindings.length > 0 && (
                          <span className="ml-2 text-[11px] text-sky-300/80">
                            📁 {m.bindings.map((b) => b.worktree).join(', ')}
                          </span>
                        )}
                      </td>
                      <td className="border-b border-slate-800">
                        <StatusBadge status={session?.status} unitCode={unit.code} />
                        {m.openSessions.length > 1 && (
                          <span className="ml-1 text-xs text-slate-400">
                            ×{m.openSessions.length} session
                          </span>
                        )}
                      </td>
                      <td className="max-w-xs truncate border-b border-slate-800 text-slate-300">
                        {task?.title ?? <span className="text-slate-600">—</span>}
                      </td>
                      <td className="border-b border-slate-800 text-slate-400">
                        {last ? formatAgo(last) : '—'}
                        {m.recentEvents[0]?.summary && (
                          <span className="ml-2 text-xs text-slate-500">{m.recentEvents[0].summary}</span>
                        )}
                      </td>
                      <td className="border-b border-slate-800 pr-2 text-right font-mono text-xs text-slate-400">
                        {firstStart(m) !== null ? formatDuration(serverNow() - firstStart(m)!) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </UnitRows>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function UnitRows(props: {
  label: string;
  code: string;
  color: string;
  list: MemberDto[];
  children: React.ReactNode;
}) {
  const activeCount = props.list.filter((m) => m.activeSession).length;
  return (
    <>
      <tr>
        <th colSpan={5} className="pb-1 pt-4 text-left">
          <span
            className="inline-flex items-center gap-2 text-sm font-semibold"
            style={{ color: props.color }}
          >
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: props.color }} />
            {props.label} <span className="text-xs text-slate-500">({props.code})</span>
            <span className="text-xs font-normal text-slate-400">
              {activeCount}/{props.list.length} đang hoạt động
            </span>
          </span>
        </th>
      </tr>
      {props.list.length === 0 ? (
        <tr>
          <td colSpan={5} className="border-b border-slate-800 py-2 pl-2 text-xs text-slate-500">
            Chưa có thành viên.
          </td>
        </tr>
      ) : (
        props.children
      )}
    </>
  );
}
