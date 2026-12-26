import { useSyncExternalStore } from 'react';
import type { Task, TaskStatus } from '../state/types';

// The timer sits outside the board, so it keeps working while the board loads or fails to load.
// This is how it sees the tasks: null whenever they can't be changed.
type BoardLink = { moveTask: (id: number, status: TaskStatus) => void; tasks: Task[] };

let link: BoardLink | null = null;
const listeners = new Set<() => void>();

export function publishBoard(next: BoardLink | null) {
  link = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useBoardLink = () => useSyncExternalStore(subscribe, () => link);
