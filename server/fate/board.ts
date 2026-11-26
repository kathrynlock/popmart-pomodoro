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

export type ReplaceTasksInput = z.infer<typeof replaceTasksInput>;
export type ImportGuestInput = z.infer<typeof importGuestInput>;

// Guest tasks go after the account's tasks with fresh ids, so an import never replaces anything.
export function appendGuestTasks(board: Task[], guest: Task[]): Task[] {
  let nextId = Math.max(0, ...board.map(({ id }) => id));
  return [...board, ...guest.map((task) => ({ ...task, id: ++nextId }))];
}
