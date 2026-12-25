import type { TaskStatus } from '../types';

export const columns: Record<TaskStatus, { title: string; dot: string }> = {
  backlog: { title: 'backlog', dot: '#A4D1F2' },
  progress: { title: 'in progress', dot: '#FFC58A' },
  done: { title: 'done', dot: '#B7DE7F' },
};

export const columnHeadingId = (status: TaskStatus) => `column-${status}`;
