import type { AppState, Task } from '../types';

const STORAGE_KEY = 'focus-friends-state';

// Only these keys are persisted; timer and modal/UI state always start fresh.
const PERSISTED_KEYS = [
  'collection',
  'displayed',
  'pending',
  'sessionMode',
  'timerMins',
  'pomoWork',
  'pomoBreak',
  'sessionBox',
] as const satisfies readonly (keyof AppState)[];

function pickPersisted(state: Partial<AppState>): Partial<AppState> {
  const result: Record<string, unknown> = {};
  for (const key of PERSISTED_KEYS) {
    if (key in state) result[key] = state[key];
  }
  return result as Partial<AppState>;
}

function readSave(): (Partial<AppState> & { tasks?: unknown }) | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    const data = saved ? JSON.parse(saved) : null;
    return data && typeof data === 'object' ? data : null;
  } catch (error) {
    console.error('Failed to load state from storage:', error);
    return null;
  }
}

function writeSave(patch: Partial<AppState> & { tasks?: Task[] }): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...readSave(), ...patch }));
  } catch (error) {
    console.error('Failed to save state to storage:', error);
  }
}

export function isTask(value: unknown): value is Task {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof value.id === 'number' &&
    Number.isFinite(value.id) &&
    'title' in value &&
    typeof value.title === 'string' &&
    'desc' in value &&
    typeof value.desc === 'string' &&
    'status' in value &&
    (value.status === 'backlog' || value.status === 'progress' || value.status === 'done')
  );
}

export const storage = {
  getState(): Partial<AppState> {
    return pickPersisted(readSave() ?? {});
  },

  setState(state: AppState): void {
    writeSave(pickPersisted(state));
  },

  getTasks(): Task[] | undefined {
    const tasks = readSave()?.tasks;
    return Array.isArray(tasks) ? tasks.filter(isTask) : undefined;
  },

  setTasks(tasks: Task[]): void {
    writeSave({ tasks });
  },
};
