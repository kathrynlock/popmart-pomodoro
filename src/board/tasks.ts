import { createContext, use } from 'react';
import {
  clientSchema,
  createClient,
  dataView,
  useRequest,
  useView,
  view,
  type EntityOf,
} from 'react-fate';
import { defaultTasks } from './defaultTasks';
import type { Task, TaskStatus } from '../state/types';
import { isTask, onSaveInOtherTab, storage } from '../state/storage';
import { applyChange, newTaskId, type Beside, type TaskChange } from './taskChanges';

type Board = { id: string; tasks: Task[] };
const boardId = 'focus-friends';

function createTaskClient(tasks: Task[]) {
  const schema = clientSchema({
    roots: { board: { id: boardId, type: 'TaskBoard' } },
    types: {
      TaskBoard: {
        defaults: (id) => ({ id, tasks }),
        view: dataView<Board>('TaskBoard')({ id: true, tasks: true }),
      },
    },
  });
  return createClient().registerClientSchema(schema, (builder) => ({
    'board.replaceTasks': builder.mutation('TaskBoard', {
      input: {
        parse(value: unknown) {
          if (!Array.isArray(value) || !value.every(isTask)) throw new TypeError('Invalid tasks');
          return value;
        },
      },
      resolve({ input, store }) {
        return store.update('TaskBoard', boardId, { tasks: input });
      },
    }),
  }));
}

declare module '@nkzw/fate' {
  interface ClientRegistration {
    client: ReturnType<typeof createTaskClient>;
  }
}

// Each board source decides how a change is saved: the guest board writes to this browser,
// a signed-in board writes to its account.
export const BoardWriter = createContext<((change: TaskChange) => void) | null>(null);

const boardView = view<EntityOf<ReturnType<typeof createTaskClient>, 'TaskBoard'>>()({
  tasks: true,
});

function createLocalBoard(tasks: Task[]) {
  const client = createTaskClient(tasks);
  // Loading before React renders keeps the first render from suspending. A suspended first render
  // commits an empty page, and React then holds the real one back for 300 ms.
  void client.request({ board: { view: boardView } });
  return client;
}

export type LocalBoard = {
  client: ReturnType<typeof createLocalBoard>;
  write: (change: TaskChange) => void;
};

function createGuestBoard(): LocalBoard {
  const client = createLocalBoard(storage.getTasks() ?? defaultTasks);
  const shown = () =>
    client.peekView(boardView, client.ref('TaskBoard', boardId, boardView))?.data.tasks ??
    defaultTasks;
  const show = (tasks: Task[]) => void client.mutations.board.replaceTasks({ input: tasks });

  onSaveInOtherTab({
    state: () => {
      const tasks = storage.getTasks();
      // Most saves are about something else, such as a setting.
      if (tasks && JSON.stringify(tasks) !== JSON.stringify(shown())) show(tasks);
    },
  });

  return {
    client,
    // Starts from what's saved, not what's shown: another tab may have saved since. Without browser
    // storage, only this tab has the tasks.
    write: (change) => {
      const tasks = applyChange(storage.getTasks() ?? shown(), change);
      storage.setTasks(tasks);
      show(tasks);
    },
  };
}

export const guestBoard = createGuestBoard();

export const readOnlyWrite = () => {};

export const createReadOnlyBoard = (tasks: Task[]): LocalBoard => ({
  client: createLocalBoard(tasks),
  write: readOnlyWrite,
});

export function useTasks() {
  const { board } = useRequest({ board: { view: boardView } });
  return useView(boardView, board).tasks;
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
