import { expect, test } from 'vite-plus/test';
import { appendGuestTasks, changeTasksInput } from '../server/fate/board.ts';
import { applyChange, NOTE_LIMIT, type TaskChange, TITLE_LIMIT } from '../src/board/taskChanges';
import type { Task, TaskStatus } from '../src/state/types';

const task = (id: number, status: TaskStatus = 'backlog'): Task => ({
  id,
  title: `task ${id}`,
  desc: '',
  status,
});
const board = [task(1), task(2), task(3, 'done')];
const ids = (tasks: Task[]) => tasks.map(({ id }) => id);

test('a new task goes last, and one put back goes beside its old neighbour', () => {
  const add = (beside?: { id: number; side: 'before' | 'after' }) =>
    ids(applyChange(board, { type: 'add', task: task(9), beside }));
  expect(add()).toEqual([1, 2, 3, 9]);
  expect(add({ id: 1, side: 'before' })).toEqual([9, 1, 2, 3]);
  expect(add({ id: 1, side: 'after' })).toEqual([1, 9, 2, 3]);
  // The neighbour was deleted on another device.
  expect(add({ id: 7, side: 'before' })).toEqual([1, 2, 3, 9]);
});

test('a move keeps the task’s place unless it names a neighbour', () => {
  const move = (beside?: { id: number; side: 'before' | 'after' }) =>
    applyChange(board, { type: 'move', id: 1, status: 'done', beside });
  expect(move()).toEqual([task(1, 'done'), task(2), task(3, 'done')]);
  expect(move({ id: 3, side: 'after' })).toEqual([task(2), task(3, 'done'), task(1, 'done')]);
  expect(move({ id: 3, side: 'before' })).toEqual([task(2), task(1, 'done'), task(3, 'done')]);
  // Beside a deleted task, or itself, it still changes column.
  expect(move({ id: 7, side: 'after' })).toEqual(move());
  expect(move({ id: 1, side: 'after' })).toEqual(move());
});

test('a change to a task another device deleted does nothing', () => {
  expect(applyChange(board, { type: 'move', id: 7, status: 'done' })).toEqual(board);
  expect(applyChange(board, { type: 'remove', id: 7 })).toEqual(board);
});

test.each<TaskChange>([
  { type: 'add', task: task(9) },
  { type: 'add', task: task(9), beside: { id: 2, side: 'before' } },
  { type: 'move', id: 1, status: 'progress' },
  { type: 'move', id: 3, status: 'backlog', beside: { id: 1, side: 'before' } },
  { type: 'remove', id: 2 },
])('sending a change twice is the same as once: %j', (change) => {
  const once = applyChange(board, change);
  expect(once).not.toEqual(board);
  expect(applyChange(once, change)).toEqual(once);
});

test('an imported task never takes the id of one that was removed', () => {
  const board = appendGuestTasks([], [task(1)]);
  const late: TaskChange = { type: 'move', id: 1, status: 'done' };
  expect(applyChange(board, late)).toEqual(board);
  expect(board).toMatchObject([{ status: 'backlog', title: 'task 1' }]);
});

test('the longest title and note the form takes are ones the server takes', () => {
  const longest = { ...task(1), title: 'x'.repeat(TITLE_LIMIT), desc: 'x'.repeat(NOTE_LIMIT) };
  const save = (added: Task) =>
    changeTasksInput.safeParse({
      id: 'a',
      key: crypto.randomUUID(),
      change: { type: 'add', task: added },
    }).success;
  expect(save(longest)).toBe(true);
  expect(save({ ...longest, desc: `${longest.desc}x` })).toBe(false);
});
