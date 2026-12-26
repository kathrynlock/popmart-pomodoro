import { createStore, useStore } from '../state/createStore';
import type { Task, TaskStatus } from '../state/types';

// The timer sits outside the board, so it keeps working while the board loads or fails to load.
// This is how it sees the tasks: null whenever they can't be changed.
type BoardLink = { moveTask: (id: number, status: TaskStatus) => void; tasks: Task[] };

const link = createStore<BoardLink | null>(null);
export const publishBoard = link.set;
export const useBoardLink = () => useStore(link);
