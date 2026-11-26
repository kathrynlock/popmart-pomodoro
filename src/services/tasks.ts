import {
  clientSchema,
  createClient,
  dataView,
  useFateClient,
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

export function createTaskClient() {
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

const boardView = view<EntityOf<ReturnType<typeof createTaskClient>, 'TaskBoard'>>()({
  tasks: true,
});

export function useTasks() {
  const { board } = useRequest({ board: { view: boardView } });
  return useView(boardView, board).tasks;
}

export function useTaskActions() {
  const client = useFateClient();

  const update = (change: (tasks: Task[]) => Task[]) => {
    const current = client.peekView(boardView, client.ref('TaskBoard', boardId, boardView))?.data;
    const tasks = change(current?.tasks ?? storage.getTasks() ?? defaultTasks);
    void client.mutations.board.replaceTasks({ input: tasks });
  };

  return {
    addTask: (task: Omit<Task, 'id'>) =>
      update((tasks) => [...tasks, { ...task, id: Math.max(0, ...tasks.map((t) => t.id)) + 1 }]),
    deleteTask: (id: number) => update((tasks) => tasks.filter((task) => task.id !== id)),
    moveTask: (id: number, status: TaskStatus) =>
      update((tasks) => tasks.map((task) => (task.id === id ? { ...task, status } : task))),
    reorderTasks: (tasks: Task[]) => update(() => tasks),
  };
}
