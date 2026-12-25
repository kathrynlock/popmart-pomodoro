import { z } from 'zod';
import type { Task } from '../../src/types/index.ts';

export const TASK_LIMIT = 300;

const task = z.object({
  id: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  title: z.string().max(300),
  desc: z.string().max(3000),
  status: z.enum(['backlog', 'progress', 'done']),
});

const tasks = z
  .array(task)
  .max(TASK_LIMIT)
  .refine(
    (list) => new Set(list.map(({ id }) => id)).size === list.length,
    'Task ids must be unique.',
  );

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
    focusTask: z.object({ id: z.number().int(), title: z.string().max(300) }).nullable(),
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
export type ReplaceTasksInput = z.infer<typeof replaceTasksInput>;
export type ImportGuestInput = z.infer<typeof importGuestInput>;

// Guest tasks go after the account's tasks with fresh ids, so an import never replaces anything.
export function appendGuestTasks(board: Task[], guest: Task[]): Task[] {
  let nextId = Math.max(0, ...board.map(({ id }) => id));
  return [...board, ...guest.map((task) => ({ ...task, id: ++nextId }))];
}
