import type { AppState } from '../state/types';

export function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const APP_NAME = 'Focus Friends';

// The browser tab's title: the time left, then a note that it's over until someone answers it.
export function tabTitle({ timer, showSessionComplete, completeKind }: AppState): string {
  if (timer.active) {
    const doing = timer.phase === 'break' ? 'break' : 'focus';
    return `${formatClock(Math.ceil(timer.left))} ${timer.running ? doing : 'paused'} · ${APP_NAME}`;
  }
  if (!showSessionComplete) return APP_NAME;
  return `${completeKind === 'pomo-break' ? "break's over!" : "🎁 time's up!"} · ${APP_NAME}`;
}

export const endMessage = (phase: AppState['timer']['phase']) =>
  phase === 'work'
    ? { title: "time's up!", body: 'your blind box is ready to open' }
    : { title: "break's over!", body: 'ready for one more focus block?' };
