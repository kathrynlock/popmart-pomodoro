import { z } from 'zod';
import {
  newTaskId,
  NOTE_LIMIT,
  type TaskChange,
  TITLE_LIMIT,
} from '../../src/board/taskChanges.ts';
import type { Task } from '../../src/state/types.ts';

export const TASK_LIMIT = 300;

const taskId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const status = z.enum(['backlog', 'progress', 'done']);
const task = z.object({
  id: taskId,
  title: z.string().max(TITLE_LIMIT),
  desc: z.string().max(NOTE_LIMIT),
  status,
});

const tasks = z
  .array(task)
  .max(TASK_LIMIT)
  .refine(
    (list) => new Set(list.map(({ id }) => id)).size === list.length,
    'Task ids must be unique.',
  );

const beside = z.object({ id: taskId, side: z.enum(['before', 'after']) });

const change: z.ZodType<TaskChange> = z.discriminatedUnion('type', [
  z.object({ type: z.literal('add'), task, beside: beside.optional() }),
  z.object({
    type: z.literal('move'),
    id: taskId,
    status,
    beside: beside.optional(),
  }),
  z.object({ type: z.literal('remove'), id: taskId }),
]);

// `key` tells a device its own changes apart. The server has no use for it.
export const changeTasksInput = z.object({ id: z.string(), key: z.uuid(), change });

// Tabs and stored copies of the app from before `changeTasks` still save this way.
export const replaceTasksInput = z.object({
  id: z.string(),
  revision: z.number().int().nonnegative(),
  tasks,
});

export const importGuestInput = z.object({
  importId: z.uuid(),
  tasks,
});

const seconds = z.number().min(0).max(86_400);

export const setTimerInput = z.object({
  id: z.string(),
  timer: z.object({
    focusTask: z.object({ id: z.number().int(), title: z.string().max(TITLE_LIMIT) }).nullable(),
    timer: z.object({
      active: z.boolean(),
      box: z.number().int().min(0).max(99),
      brk: seconds,
      changedAt: z.number().int().positive(),
      endsAt: z.number().nonnegative(),
      id: z.string().regex(/^[\w-]{1,64}$/),
      left: seconds,
      mode: z.enum(['timer', 'pomodoro']),
      phase: z.enum(['work', 'break']),
      running: z.boolean(),
      total: seconds,
      work: seconds,
    }),
  }),
});

export type SetTimerInput = z.infer<typeof setTimerInput>;
export type ChangeTasksInput = z.infer<typeof changeTasksInput>;
export type ReplaceTasksInput = z.infer<typeof replaceTasksInput>;
export type ImportGuestInput = z.infer<typeof importGuestInput>;

// Guest tasks go after the account's tasks with ids nothing has had, so an import never replaces
// anything and a change still waiting on another device never lands on one of them.
export function appendGuestTasks(board: Task[], guest: Task[]): Task[] {
  let nextId = Math.max(newTaskId(), ...board.map(({ id }) => id));
  return [...board, ...guest.map((task) => ({ ...task, id: ++nextId }))];
}
