import type { TaskStatus } from '../state/types';

export const columns: Record<TaskStatus, { title: string; dot: string }> = {
  backlog: { title: 'backlog', dot: '#A4D1F2' },
  progress: { title: 'in progress', dot: '#FFC58A' },
  done: { title: 'done', dot: '#B7DE7F' },
};

// Left to right.
export const TASK_ORDER: readonly TaskStatus[] = ['backlog', 'progress', 'done'];

export const columnHeadingId = (status: TaskStatus) => `column-${status}`;
