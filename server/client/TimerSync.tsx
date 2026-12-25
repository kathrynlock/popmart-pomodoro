import { useEffect, useEffectEvent } from 'react';
import { useAppState } from '../../src/context/AppContext.tsx';
import type { SyncedTimer } from '../../src/types/index.ts';

// Keeps this device's timer and the account's the same. The newest change wins, so sending one twice,
// or late, is safe.
export function TimerSync({
  saved,
  send,
  userId,
}: {
  saved: SyncedTimer | null;
  send: (timer: SyncedTimer) => Promise<unknown>;
  userId: string;
}) {
  const { state, dispatch } = useAppState();
  const { timer, focusTask } = state;
  const { account, changedAt } = timer;

  const compare = useEffectEvent(() => {
    const savedAt = saved?.timer.changedAt ?? 0;
    const adopt = () =>
      saved &&
      dispatch({
        type: 'ADOPT_TIMER',
        payload: { ...saved, timer: { ...saved.timer, account: userId } },
        now: Date.now(),
      });
    if (account !== userId) {
      // This browser's own timer joins the account, unless the account already has one going.
      if (saved && (saved.timer.active || !timer.active)) adopt();
      else dispatch({ type: 'CLAIM_TIMER', payload: { account: userId, after: savedAt } });
    } else if (savedAt > changedAt) {
      adopt();
    } else if (changedAt > savedAt) {
      const { account: _, ...rest } = timer;
      send({ timer: rest, focusTask }).catch((error: unknown) => {
        // The next change, or returning to this tab, tries again.
        console.warn(error);
      });
    }
  });

  useEffect(() => compare(), [account, changedAt, saved, userId]);

  useEffect(() => {
    const retry = () => compare();
    window.addEventListener('focus', retry);
    window.addEventListener('online', retry);
    return () => {
      window.removeEventListener('focus', retry);
      window.removeEventListener('online', retry);
    };
  }, []);

  return null;
}
