import type {
  BindingDto,
  ManualStartInput,
  RoomDto,
  RoomSnapshot,
  SessionDetail,
  SessionDto,
  TaskCreateInput,
  TaskDto,
  TaskPatchInput,
} from '@vo/shared';

/**
 * API base URL. Dev: VITE_API_URL or localhost:3001. Production build without VITE_API_URL:
 * same origin (the API serves the web app).
 */
const configuredApi = (import.meta.env.VITE_API_URL as string | undefined)?.trim();
export const API_URL: string =
  configuredApi || (import.meta.env.PROD ? window.location.origin : 'http://localhost:3001');

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    let msg = `${res.status} ${res.statusText}`;
    try {
      const body = (await res.json()) as { message?: unknown };
      if (typeof body.message === 'string') msg = body.message;
    } catch {
      /* non-JSON error body */
    }
    throw new ApiError(res.status, msg);
  }
  return (await res.json()) as T;
}

const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const api = {
  rooms: () => request<RoomDto[]>('/rooms'),
  snapshot: (roomId: string) => request<RoomSnapshot>(`/rooms/${roomId}/snapshot`),
  session: (id: string, cursor?: string | null) =>
    request<SessionDetail>(
      `/sessions/${id}?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`,
    ),
  manualStart: (input: ManualStartInput) =>
    request<SessionDto>('/sessions/manual/start', json('POST', input)),
  stopSession: (id: string) => request<SessionDto>(`/sessions/${id}/stop`, { method: 'POST' }),
  assignTask: (id: string, taskId: string | null) =>
    request<SessionDto>(`/sessions/${id}`, json('PATCH', { taskId })),
  createTask: (input: TaskCreateInput) => request<TaskDto>('/tasks', json('POST', input)),
  patchTask: (id: string, input: TaskPatchInput) => request<TaskDto>(`/tasks/${id}`, json('PATCH', input)),
  moveBinding: (id: string, memberId: string) =>
    request<BindingDto>(`/bindings/${id}`, json('PATCH', { memberId })),
};
