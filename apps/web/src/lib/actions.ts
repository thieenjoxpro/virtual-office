import type { SessionDto, TaskDto, TaskStatus } from '@vo/shared';
import { api } from './api';
import { useOfficeStore } from '../store/officeStore';

/** API calls that also update the store immediately (the socket echo is idempotent). */

const applySession = (session: SessionDto) =>
  useOfficeStore.getState().applyMemberStatus({
    memberId: session.memberId,
    sessionId: session.id,
    status: session.status,
    summary: null,
    at: new Date().toISOString(),
    session: session.endedAt ? null : session,
  });

export async function startManualSession(memberId: string, taskId?: string): Promise<void> {
  applySession(await api.manualStart({ memberId, ...(taskId ? { taskId } : {}) }));
}

export async function stopSession(sessionId: string): Promise<void> {
  applySession(await api.stopSession(sessionId));
}

export async function assignSessionTask(sessionId: string, taskId: string | null): Promise<void> {
  applySession(await api.assignTask(sessionId, taskId));
}

export async function createTask(unitId: string, title: string, assigneeId: string | null): Promise<void> {
  useOfficeStore.getState().applyTask(await api.createTask({ unitId, title, assigneeId }));
}

/** Move a worktree to another desk; the server broadcasts office:changed → snapshot refetch. */
export async function moveWorktree(bindingId: string, memberId: string): Promise<void> {
  await api.moveBinding(bindingId, memberId);
}

/** Optimistic status move; rolls back on error. */
export async function moveTask(task: TaskDto, status: TaskStatus): Promise<void> {
  const { applyTask } = useOfficeStore.getState();
  applyTask({ ...task, status });
  try {
    applyTask(await api.patchTask(task.id, { status }));
  } catch (e) {
    applyTask(task);
    throw e;
  }
}
