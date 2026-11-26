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

type Board = { id: string; tasks: Task[] };
const boardId = 'focus-friends';

const schema = clientSchema({
  roots: { board: { id: boardId, type: 'TaskBoard' } },
  types: {
    TaskBoard: {
      defaults: (id) => ({ id, tasks: storage.getTasks() ?? defaultTasks }),
      view: dataView<Board>('TaskBoard')({ id: true, tasks: true }),
    },
  },
});

function createTaskClient() {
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
        storage.setTasks(input);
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

export type TaskChange = (tasks: Task[]) => Task[];

// Each board source decides how a change is saved: the guest board writes to this browser,
// a signed-in board writes to its account.
export const BoardWriter = createContext<((change: TaskChange) => void) | null>(null);

const boardView = view<EntityOf<ReturnType<typeof createTaskClient>, 'TaskBoard'>>()({
  tasks: true,
});

export function createGuestBoard() {
  const client = createTaskClient();
  const write = (change: TaskChange) => {
    const current = client.peekView(boardView, client.ref('TaskBoard', boardId, boardView))?.data;
    void client.mutations.board.replaceTasks({
      input: change(current?.tasks ?? storage.getTasks() ?? defaultTasks),
    });
  };
  return { client, write };
}

export function useTasks() {
  const { board } = useRequest({ board: { view: boardView } });
  return useView(boardView, board).tasks;
}

export function useTaskActions() {
  const update = use(BoardWriter);
  if (!update) throw new Error('useTaskActions needs a board provider.');

  return {
    addTask: (task: Omit<Task, 'id'>) =>
      update((tasks) => [...tasks, { ...task, id: Math.max(0, ...tasks.map((t) => t.id)) + 1 }]),
    deleteTask: (id: number) => update((tasks) => tasks.filter((task) => task.id !== id)),
    moveTask: (id: number, status: TaskStatus) =>
      update((tasks) => tasks.map((task) => (task.id === id ? { ...task, status } : task))),
    reorderTasks: (tasks: Task[]) => update(() => tasks),
  };
}
