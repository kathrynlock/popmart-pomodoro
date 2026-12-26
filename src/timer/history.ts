import { TITLE_LIMIT } from '../board/taskChanges';
import type { FocusSession } from '../state/types';
import { isRecord } from '../state/isRecord';

const DAYS_SHOWN = 7;

export function isSession(value: unknown): value is FocusSession {
  if (!isRecord(value)) return false;
  const { id, endedAt, seconds, task } = value;
  return (
    typeof id === 'string' &&
    Number.isSafeInteger(endedAt) &&
    Number.isSafeInteger(seconds) &&
    (task === null || (typeof task === 'string' && task.length <= TITLE_LIMIT))
  );
}

// Every session from both lists, once each, oldest first. A session never changes after it ends.
export function mergeSessions(first: FocusSession[], second: FocusSession[]): FocusSession[] {
  const sessions = new Map([...first, ...second].map((session) => [session.id, session]));
  return [...sessions.values()].sort((a, b) => a.endedAt - b.endedAt);
}

type Day = { date: Date; seconds: number; sessions: number };

// The last seven days, ending today, in this device's time zone. A session counts on the day it
// ended.
export function summarize(sessions: FocusSession[], now = new Date()) {
  const days: Day[] = Array.from({ length: DAYS_SHOWN }, (_, index) => ({
    date: new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_SHOWN + 1 + index),
    seconds: 0,
    sessions: 0,
  }));
  const byDate = new Map(days.map((day) => [day.date.toDateString(), day]));
  const byTask = new Map<string | null, number>();
  for (const { endedAt, seconds, task } of sessions) {
    const day = byDate.get(new Date(endedAt).toDateString());
    if (!day) continue;
    day.seconds += seconds;
    day.sessions += 1;
    byTask.set(task, (byTask.get(task) ?? 0) + seconds);
  }
  return {
    days,
    today: days.at(-1)?.seconds ?? 0,
    total: days.reduce((sum, day) => sum + day.seconds, 0),
    tasks: [...byTask]
      .map(([title, seconds]) => ({ title, seconds }))
      .sort((a, b) => b.seconds - a.seconds),
  };
}

export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  const hours = Math.floor(minutes / 60);
  if (!hours) return `${minutes} min`;
  return minutes % 60 ? `${hours} h ${minutes % 60} min` : `${hours} h`;
}
