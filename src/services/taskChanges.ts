import type { Task, TaskStatus } from '../types';

// One edit to a board. It names the task it's about, not the whole board, so an edit made offline
// can be applied to whatever the board has become since.
export type TaskChange =
  | { type: 'add'; task: Task }
  // Without `beside`, the task keeps its place in the list and only changes column.
  | {
      type: 'move';
      id: number;
      status: TaskStatus;
      beside?: { id: number; side: 'before' | 'after' };
    }
  | { type: 'remove'; id: number };

// Applying a change twice gives the same board as applying it once, because a save whose answer was
// lost is sent again. A change to a task that's gone does nothing: the delete wins.
export function applyChange(tasks: Task[], change: TaskChange): Task[] {
  switch (change.type) {
    case 'add':
      return tasks.some(({ id }) => id === change.task.id) ? tasks : [...tasks, change.task];
    case 'remove':
      return tasks.filter(({ id }) => id !== change.id);
    case 'move': {
      const { beside, id, status } = change;
      const task = tasks.find((other) => other.id === id);
      if (!task) return tasks;
      const moved = { ...task, status };
      const others = tasks.filter((other) => other.id !== id);
      const index = beside ? others.findIndex((other) => other.id === beside.id) : -1;
      if (index < 0) return tasks.map((other) => (other.id === id ? moved : other));
      return others.toSpliced(beside?.side === 'after' ? index + 1 : index, 0, moved);
    }
  }
}

// Unique across devices, so tasks added on two of them while offline never share an id.
export const newTaskId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
