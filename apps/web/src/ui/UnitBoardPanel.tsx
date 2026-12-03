import { useState, type FormEvent } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { TASK_STATUSES, type TaskDto, type TaskStatus } from '@vo/shared';
import { useOfficeStore } from '../store/officeStore';
import { createTask, moveTask } from '../lib/actions';

const COLUMN_LABEL: Record<TaskStatus, string> = {
  TODO: 'To do',
  IN_PROGRESS: 'In progress',
  REVIEW: 'Review',
  DONE: 'Done',
};

export function UnitBoardPanel({ unitId }: { unitId: string }) {
  const unit = useOfficeStore((s) => s.units[unitId]);
  const tasks = useOfficeStore((s) => s.tasks);
  const members = useOfficeStore((s) => s.members);
  const closePanel = useOfficeStore((s) => s.closePanel);
  const [title, setTitle] = useState('');
  const [assignee, setAssignee] = useState('');
  const [error, setError] = useState<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  if (!unit) return null;
  const unitTasks = Object.values(tasks)
    .filter((t) => t.unitId === unitId)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const unitMembers = Object.values(members).filter((m) => m.unitId === unitId);

  const onDragEnd = (e: DragEndEvent) => {
    const task = tasks[String(e.active.id)];
    const status = e.over?.id as TaskStatus | undefined;
    if (!task || !status || task.status === status) return;
    setError(null);
    moveTask(task, status).catch((err: unknown) =>
      setError(err instanceof Error ? err.message : String(err)),
    );
  };

  const onCreate = (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    setError(null);
    createTask(unitId, t, assignee || null)
      .then(() => setTitle(''))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)));
  };

  return (
    <section
      role="dialog"
      aria-label={`Bảng task ${unit.name}`}
      className="absolute inset-x-4 bottom-4 top-16 z-30 mx-auto flex max-w-6xl flex-col rounded-lg border border-slate-600 bg-slate-900 shadow-2xl"
    >
      <header className="flex items-center gap-3 border-b border-slate-700 p-3">
        <span className="h-3 w-3 rounded-sm" style={{ backgroundColor: unit.color }} />
        <h2 className="font-semibold">Bảng task · {unit.name}</h2>
        <form onSubmit={onCreate} className="ml-auto flex items-center gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tạo task nhanh…"
            maxLength={200}
            className="w-64 rounded border border-slate-600 bg-slate-800 px-2 py-1 text-sm"
            aria-label="Tiêu đề task mới"
          />
          <select
            value={assignee}
            onChange={(e) => setAssignee(e.target.value)}
            className="rounded border border-slate-600 bg-slate-800 px-2 py-1 text-sm"
            aria-label="Người nhận"
          >
            <option value="">Chưa giao</option>
            {unitMembers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
          <button type="submit" className="rounded bg-sky-600 px-3 py-1 text-sm font-medium hover:bg-sky-500">
            + Thêm
          </button>
        </form>
        <button
          type="button"
          onClick={closePanel}
          className="rounded px-2 text-slate-400 hover:bg-slate-800"
          aria-label="Đóng (Esc)"
        >
          ✕
        </button>
      </header>
      {error && <p className="mx-3 mt-2 rounded bg-red-900/40 px-2 py-1 text-xs text-red-300">{error}</p>}
      <DndContext sensors={sensors} onDragEnd={onDragEnd}>
        <div className="grid min-h-0 flex-1 grid-cols-4 gap-3 p-3">
          {TASK_STATUSES.map((status) => (
            <Column
              key={status}
              status={status}
              tasks={unitTasks.filter((t) => t.status === status)}
              members={members}
            />
          ))}
        </div>
      </DndContext>
    </section>
  );
}

function Column({
  status,
  tasks,
  members,
}: {
  status: TaskStatus;
  tasks: TaskDto[];
  members: Record<string, { name: string }>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  return (
    <div
      ref={setNodeRef}
      data-column={status}
      className={`flex min-h-0 flex-col rounded-md border p-2 ${isOver ? 'border-sky-500 bg-sky-950/40' : 'border-slate-700 bg-slate-800/40'}`}
    >
      <h3 className="mb-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-400">
        {COLUMN_LABEL[status]} <span className="rounded bg-slate-700 px-1.5">{tasks.length}</span>
      </h3>
      <ul className="flex-1 space-y-2 overflow-y-auto">
        {tasks.map((t) => (
          <TaskCard key={t.id} task={t} assignee={t.assigneeId ? members[t.assigneeId]?.name : undefined} />
        ))}
      </ul>
    </div>
  );
}

function TaskCard({ task, assignee }: { task: TaskDto; assignee: string | undefined }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id });
  const style = transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined;
  return (
    <li
      ref={setNodeRef}
      style={style}
      {...listeners}
      {...attributes}
      data-task={task.id}
      className={`cursor-grab rounded border border-slate-600 bg-slate-800 p-2 text-sm shadow focus:outline-none focus:ring-2 focus:ring-sky-500 ${isDragging ? 'z-50 opacity-80 shadow-xl' : ''}`}
    >
      <p className="text-slate-100">{task.title}</p>
      <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-400">
        <span>{assignee ?? 'Chưa giao'}</span>
        {task.link && (
          <a
            href={task.link}
            target="_blank"
            rel="noreferrer"
            className="ml-auto text-sky-400 hover:underline"
            onPointerDown={(e) => e.stopPropagation()}
          >
            link ↗
          </a>
        )}
      </div>
    </li>
  );
}
