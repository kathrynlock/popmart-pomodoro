import { useEffect, useEffectEvent, useState } from 'react';
import { useAppState } from '../context/AppContext';
import { storage } from '../services/storage';

const LOCK = 'focus-friends-timer';
// After a reload, the old page can hold the lock for a moment.
const RETRIES = 20;
const RETRY_MS = 100;

// Keeps the running timer in this browser, so a reload or a closed app doesn't lose it.
// Only the tab holding the lock saves it or picks it up, so tabs don't run copies of one timer. A tab
// picks one up only as it opens: later, its collection could be older than the saved one.
export function useSavedTimer(): void {
  const { state, dispatch } = useAppState();
  const { timer, focusTask } = state;
  const { active, running, endsAt, phase, id } = timer;
  const [waiting, setWaiting] = useState(() => storage.getTimer() !== null);
  const [keeping, setKeeping] = useState(false);
  const wanted = active || waiting;

  const pickUp = useEffectEvent(() => {
    const saved = active ? null : storage.getTimer();
    if (saved) dispatch({ type: 'RESTORE_TIMER', payload: saved, now: Date.now() });
    setWaiting(false);
    setKeeping(true);
  });

  const request = useEffectEvent(
    (signal: AbortSignal, callback: (lock: Lock | null) => Promise<void> | void) =>
      // A tab that started its own timer waits its turn to save it.
      navigator.locks.request(LOCK, active ? { signal } : { ifAvailable: true }, callback),
  );

  useEffect(() => {
    if (!wanted) return;
    const stopped = new AbortController();
    const { signal } = stopped;
    let release = () => {};
    let retries = 0;
    const claim = () => {
      if (signal.aborted) return;
      request(signal, (lock) => {
        if (signal.aborted) return;
        if (lock) {
          pickUp();
          return new Promise<void>((resolve) => (release = resolve));
        }
        if (retries++ < RETRIES) setTimeout(claim, RETRY_MS);
        else setWaiting(false);
      }).catch(() => {
        // The timer ended before this tab's turn came.
      });
    };
    claim();
    return () => {
      stopped.abort();
      release();
      setKeeping(false);
    };
  }, [wanted]);

  // The end time says how much is left, so there's nothing to save on each tick.
  const save = useEffectEvent(() => storage.setTimer(active ? { timer, focusTask } : null));
  useEffect(() => {
    if (keeping) save();
  }, [keeping, active, running, endsAt, phase, id, focusTask]);
}
