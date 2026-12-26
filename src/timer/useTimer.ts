import { useEffect, useEffectEvent } from 'react';
import { useAppActions, useAppState } from '../state/AppContext';
import { alertOnce } from './alerts';
import { endMessage, tabTitle } from './clock';
import { mergeBoxes } from '../figures/collection';
import { mergeSessions } from './history';
import { useScreenAwake } from './useScreenAwake';
import { onSaveInOtherTab, pickSettings, storage } from '../state/storage';

// Runs the session timer: counts it down, ends it, saves it and shows it in the tab's title.
export function useTimer(): void {
  useSharedTimer();
  useCountdown();
  useTimerEnd();

  const { state } = useAppState();
  useScreenAwake(state.timer.running);
  const title = tabTitle(state);
  useEffect(() => {
    document.title = title;
  }, [title]);
}

function useCountdown(): void {
  const { state, dispatch } = useAppState();
  const { running } = state.timer;

  useEffect(() => {
    if (!running) return;

    const tick = () => dispatch({ type: 'TICK_TIMER', now: Date.now() });
    const interval = setInterval(tick, 1000);
    // Hidden tabs get few timer callbacks: catch up as soon as the tab is shown again.
    document.addEventListener('visibilitychange', tick);
    // Keeps the end on time, and the tab's countdown moving, while the tab is hidden.
    const worker = new Worker(new URL('./ticker.worker.ts', import.meta.url), {
      type: 'module',
    });
    worker.addEventListener('message', () => {
      if (document.hidden) tick();
    });

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
      worker.terminate();
    };
  }, [running, dispatch]);
}

function useTimerEnd(): void {
  const { timer, sound, notify } = useAppState().state;
  const { completeWorkPhase, completeBreakPhase } = useAppActions();

  const endWhenOver = useEffectEvent(() => {
    if (timer.left !== 0 || !timer.active || !timer.running) return;
    void alertOnce(`${timer.id}-${timer.phase}`, { ...endMessage(timer.phase), sound, notify });
    if (timer.phase === 'break') completeBreakPhase();
    else completeWorkPhase(timer.mode === 'pomodoro' ? 'pomo-work' : 'timer-work');
  });
  useEffect(() => endWhenOver(), [timer]);
}

// Saves the timer in this browser, so a reload or a closed app doesn't lose it, and follows changes
// made in its other tabs.
function useSharedTimer(): void {
  const { state, dispatch } = useAppState();
  const { timer, focusTask, account, boxes, displayed, sessions } = state;
  const { account: syncedWith, active, changedAt, endsAt, running } = timer;

  // The end time says how much is left, so there's nothing to save on each tick.
  const save = useEffectEvent(() => {
    if (changedAt && changedAt >= (storage.getTimer()?.timer.changedAt ?? 0)) {
      storage.setTimer({ timer, focusTask });
    }
  });
  useEffect(() => save(), [syncedWith, active, changedAt, endsAt, running, focusTask]);

  const followTimer = useEffectEvent(() => {
    const saved = storage.getTimer();
    if (saved && saved.timer.changedAt > changedAt) {
      dispatch({ type: 'ADOPT_TIMER', payload: saved, now: Date.now() });
    }
  });

  // Every open tab finishes the shared timer and saves its boxes, so each needs the others' boxes.
  // Signed in, the account does this.
  const followGuest = useEffectEvent(() => {
    if (account !== null || storage.getLastAccount() !== null) return;
    const saved = storage.getGuestCollection();
    const next = {
      boxes: mergeBoxes(saved.boxes, boxes),
      displayed: saved.displayed,
      sessions: mergeSessions(saved.sessions, sessions),
    };
    if (JSON.stringify(next) === JSON.stringify({ boxes, displayed, sessions })) return;
    dispatch({ type: 'MERGE_COLLECTION', payload: { ...next, archived: [] } });
  });

  // Any open tab may be the one that alerts, and each saves its own settings, so a tab that missed a
  // change would both use the old choice and save it back.
  const followSettings = useEffectEvent(() => {
    const settings = pickSettings(state);
    const next = { ...settings, ...storage.getSettings() };
    if (JSON.stringify(next) === JSON.stringify(settings)) return;
    dispatch({ type: 'SET_SETTINGS', payload: next });
  });

  useEffect(
    () =>
      onSaveInOtherTab({
        timer: () => followTimer(),
        state: () => {
          followSettings();
          followGuest();
        },
      }),
    [],
  );
}
