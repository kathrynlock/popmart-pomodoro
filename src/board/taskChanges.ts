import type { Task, TaskStatus } from '../state/types';

// The server refuses anything longer, so the form stops there.
export const TITLE_LIMIT = 300;
export const NOTE_LIMIT = 3000;

export type Beside = { id: number; side: 'before' | 'after' };

// One edit to a board. It names the task it's about, not the whole board, so an edit made offline
// can be applied to whatever the board has become since.
export type TaskChange =
  // `beside` puts a removed task back where it was. Without it, a task goes last.
  | { type: 'add'; task: Task; beside?: Beside }
  // Without `beside`, the task keeps its place in the list and only changes column.
  | {
      type: 'move';
      id: number;
      status: TaskStatus;
      beside?: Beside;
    }
  | { type: 'remove'; id: number };

// Null when the task to go beside is gone.
function insert(tasks: Task[], task: Task, beside: Beside | undefined): Task[] | null {
  const index = beside ? tasks.findIndex(({ id }) => id === beside.id) : -1;
  return index < 0 ? null : tasks.toSpliced(beside?.side === 'after' ? index + 1 : index, 0, task);
}

// Applying a change twice gives the same board as applying it once, because a save whose answer was
// lost is sent again. A change to a task that's gone does nothing: the delete wins.
export function applyChange(tasks: Task[], change: TaskChange): Task[] {
  switch (change.type) {
    case 'add':
      if (tasks.some(({ id }) => id === change.task.id)) return tasks;
      return insert(tasks, change.task, change.beside) ?? [...tasks, change.task];
    case 'remove':
      return tasks.filter(({ id }) => id !== change.id);
    case 'move': {
      const { beside, id, status } = change;
      const task = tasks.find((other) => other.id === id);
      if (!task) return tasks;
      const moved = { ...task, status };
      const others = tasks.filter((other) => other.id !== id);
      return (
        insert(others, moved, beside) ?? tasks.map((other) => (other.id === id ? moved : other))
      );
    }
  }
}

// Unique across devices, so tasks added on two of them while offline never share an id.
export const newTaskId = () => Date.now() * 1000 + Math.floor(Math.random() * 1000);
