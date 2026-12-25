import { useEffect, useEffectEvent, useRef } from 'react';
import { useAppState } from '../../src/context/AppContext.tsx';
import { type Collection, mergeBoxes } from '../../src/services/collection.ts';
import { storage } from '../../src/services/storage.ts';

type Saved = { boxes: Collection['boxes']; displayed: string[] | null };

const BATCH = 1000;
const sameOrder = (a: string[], b: string[] | null) => JSON.stringify(a) === JSON.stringify(b);

// Signed out: show the browser's own collection again.
export function GuestCollection() {
  const { state, dispatch } = useAppState();
  const { account } = state;
  useEffect(() => {
    if (account === null) return;
    storage.removeAccountCopies(account);
    dispatch({
      type: 'USE_COLLECTION',
      payload: { ...storage.getGuestCollection(), account: null },
    });
  }, [account, dispatch]);
  return null;
}

// Signed in: keep the account's collection and this device's the same. Each request sends the boxes
// the account doesn't have yet and brings back all of them, so a failed one is safe to repeat.
export function CollectionSync({
  onSessionLost,
  userId,
}: {
  onSessionLost: () => void;
  userId: string;
}) {
  const { state, dispatch } = useAppState();
  const { account, boxes, displayed } = state;
  const saved = useRef<Saved | null>(null);
  // The shelf order last agreed with the account. A different one here is a change to send.
  const agreed = useRef<string[] | null>(null);
  const syncing = useRef(false);

  const open = useEffectEvent(() => {
    const local = storage.getAccountCollection(userId);
    const guest = storage.claimGuestCollection(userId);
    const start = {
      boxes: mergeBoxes(local?.boxes ?? [], guest?.boxes ?? []),
      displayed: local?.displayed ?? guest?.displayed ?? [],
    };
    agreed.current = start.displayed;
    dispatch({ type: 'USE_COLLECTION', payload: { ...start, account: userId } });
  });
  useEffect(() => open(), [userId]);

  const unsent = () => {
    const known = new Map(saved.current?.boxes.map((box) => [box.id, box.figure]));
    return boxes.filter(({ figure, id }) => !known.has(id) || (figure && !known.get(id)));
  };
  const shelfChanged = () => saved.current !== null && !sameOrder(displayed, agreed.current);

  const receive = useEffectEvent((next: Saved, sentDisplayed: string[]) => {
    const changedHere =
      !sameOrder(displayed, sentDisplayed) || !sameOrder(displayed, agreed.current);
    const keepHere =
      next.displayed === null || (changedHere && !sameOrder(displayed, next.displayed));
    saved.current = next;
    agreed.current = next.displayed;
    dispatch({
      type: 'MERGE_COLLECTION',
      payload: { boxes: next.boxes, ...(!keepHere && { displayed: next.displayed! }) },
    });
  });

  const sync = useEffectEvent(async () => {
    if (syncing.current || account !== userId) return;
    syncing.current = true;
    try {
      const response = await fetch('/api/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boxes: unsent().slice(0, BATCH),
          ...(shelfChanged() && { displayed }),
        }),
      });
      if (response.status === 401) return onSessionLost();
      if (!response.ok) throw new Error(`Collection sync failed: ${response.status}`);
      receive((await response.json()) as Saved, displayed);
    } catch (error) {
      // The next change, or returning to this tab, tries again.
      console.warn(error);
    } finally {
      syncing.current = false;
    }
  });

  const syncChanges = useEffectEvent(() => {
    if (saved.current === null || unsent().length > 0 || shelfChanged()) void sync();
  });

  // After signing out, this browser forgets the account's collection once the account has it all.
  const close = useEffectEvent(() => {
    if (saved.current && unsent().length === 0 && !shelfChanged()) {
      storage.removeAccountCollection(userId);
    }
  });
  useEffect(() => () => close(), []);

  useEffect(() => {
    syncChanges();
  }, [account, boxes, displayed]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') void sync();
    };
    window.addEventListener('focus', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return null;
}
