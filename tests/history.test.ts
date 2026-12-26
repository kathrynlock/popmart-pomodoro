import { expect, test } from 'vite-plus/test';
import { mergeSessions, summarize } from '../src/timer/history';
import type { FocusSession } from '../src/state/types';

const session = (id: string, endedAt: number, task: string | null = null): FocusSession => ({
  id,
  endedAt,
  seconds: 600,
  task,
});

test('merging keeps each session once, oldest first', () => {
  const [a, b, c] = [session('a', 1), session('b', 2), session('c', 3)];
  expect(mergeSessions([c, a], [b, a])).toEqual([a, b, c]);
});

test('a week’s summary counts a session on the day it ended', () => {
  // Local times, so this holds in every time zone. The week includes a clock change in many.
  const now = new Date(2026, 2, 10, 12);
  const at = (day: number, hour = 0, minute = 0) => new Date(2026, 2, day, hour, minute).getTime();
  const { days, tasks, today, total } = summarize(
    [
      session('too old', at(3, 23, 59), 'write'),
      session('first day', at(4), 'write'),
      session('yesterday', at(9, 23, 59), 'read'),
      session('today', at(10), 'write'),
      session('no task', at(10, 1)),
    ],
    now,
  );
  expect(days.map(({ date }) => date.getDate())).toEqual([4, 5, 6, 7, 8, 9, 10]);
  expect(days.map(({ sessions }) => sessions)).toEqual([1, 0, 0, 0, 0, 1, 2]);
  expect({ today, total }).toEqual({ today: 1200, total: 2400 });
  expect(tasks).toEqual([
    { title: 'write', seconds: 1200 },
    { title: 'read', seconds: 600 },
    { title: null, seconds: 600 },
  ]);
});
