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
import { defaultTasks } from '../data/defaultTasks';
import type { Task, TaskStatus } from '../types';
import { isTask, storage } from './storage';
import { applyChange, newTaskId, type TaskChange } from './taskChanges';

type Board = { id: string; tasks: Task[] };
const boardId = 'focus-friends';

type TaskSource = { load: () => Task[]; save: (tasks: Task[]) => void };

const browserTasks: TaskSource = {
  load: () => storage.getTasks() ?? defaultTasks,
  save: (tasks) => storage.setTasks(tasks),
};

function createTaskClient({ load, save }: TaskSource) {
  const schema = clientSchema({
    roots: { board: { id: boardId, type: 'TaskBoard' } },
    types: {
      TaskBoard: {
        defaults: (id) => ({ id, tasks: load() }),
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
        const board = store.update('TaskBoard', boardId, { tasks: input });
        save(input);
        return board;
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

function createLocalBoard(source: TaskSource) {
  const client = createTaskClient(source);
  const write = (change: TaskChange) => {
    const current = client.peekView(boardView, client.ref('TaskBoard', boardId, boardView))?.data;
    void client.mutations.board.replaceTasks({
      input: applyChange(current?.tasks ?? source.load(), change),
    });
  };
  // Loading before React renders keeps the first render from suspending. A suspended first render
  // commits an empty page, and React then holds the real one back for 300 ms.
  void client.request({ board: { view: boardView } });
  return { client, write };
}

export type LocalBoard = ReturnType<typeof createLocalBoard>;

export const guestBoard = createLocalBoard(browserTasks);

export const readOnlyWrite = () => {};

export const createReadOnlyBoard = (tasks: Task[]): LocalBoard => ({
  ...createLocalBoard({ load: () => tasks, save: () => {} }),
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
    placeTask: (id: number, status: TaskStatus, beside: { id: number; side: 'before' | 'after' }) =>
      update({ type: 'move', id, status, beside }),
  };
}
