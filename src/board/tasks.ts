import { createContext, use } from 'react';
import { defaultTasks } from './defaultTasks';
import { createStore, useStore, type Store } from '../state/createStore';
import type { Task, TaskStatus } from '../state/types';
import { onSaveInOtherTab, storage } from '../state/storage';
import { applyChange, newTaskId, type Beside, type TaskChange } from './taskChanges';

// Each board source decides how a change is saved: the guest board writes to this browser,
// a signed-in board writes to its account.
export const BoardWriter = createContext<((change: TaskChange) => void) | null>(null);

export type LocalBoard = {
  list: Store<Task[]>; // the tasks on screen
  write: (change: TaskChange) => void;
};

function createGuestBoard(): LocalBoard {
  const list = createStore(storage.getTasks() ?? defaultTasks);

  onSaveInOtherTab({
    state: () => {
      const tasks = storage.getTasks();
      // Most saves are about something else, such as a setting.
      if (tasks && JSON.stringify(tasks) !== JSON.stringify(list.get())) list.set(tasks);
    },
  });

  return {
    list,
    // Starts from what's saved, not what's shown: another tab may have saved since. Without browser
    // storage, only this tab has the tasks.
    write: (change) => {
      const tasks = applyChange(storage.getTasks() ?? list.get(), change);
      storage.setTasks(tasks);
      list.set(tasks);
    },
  };
}

export const guestBoard = createGuestBoard();

export const readOnlyWrite = () => {};

export const createReadOnlyBoard = (tasks: Task[]): LocalBoard => ({
  list: createStore(tasks),
  write: readOnlyWrite,
});

export const TaskList = createContext<LocalBoard['list'] | null>(null);

export function useTasks() {
  const list = use(TaskList);
  if (!list) throw new Error('useTasks needs a board provider.');
  return useStore(list);
}

export function useTaskActions() {
  const update = use(BoardWriter);
  if (!update) throw new Error('useTaskActions needs a board provider.');

  return {
    addTask: (task: Omit<Task, 'id'>) =>
      update({ type: 'add', task: { ...task, id: newTaskId() } }),
    deleteTask: (id: number) => update({ type: 'remove', id }),
    moveTask: (id: number, status: TaskStatus) => update({ type: 'move', id, status }),
    restoreTask: (task: Task, beside?: Beside) => update({ type: 'add', task, beside }),
    placeTask: (id: number, status: TaskStatus, beside: Beside) =>
      update({ type: 'move', id, status, beside }),
  };
}
