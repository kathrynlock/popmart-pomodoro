import { useEffect, useEffectEvent } from 'react';
import { useAppState } from '../context/AppContext';
import { mergeBoxes } from '../services/collection';
import { mergeSessions } from '../services/history';
import { onSaveInOtherTab, storage } from '../services/storage';

// Saves the timer in this browser, so a reload or a closed app doesn't lose it, and follows changes
// made in its other tabs.
export function useSharedTimer(): void {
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

  useEffect(
    () => onSaveInOtherTab({ timer: () => followTimer(), collection: () => followGuest() }),
    [],
  );
}
