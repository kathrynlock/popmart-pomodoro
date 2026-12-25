import { useEffect, useEffectEvent, useRef } from 'react';
import { useAppState } from '../../src/context/AppContext.tsx';
import { type Collection, mergeBoxes } from '../../src/services/collection.ts';
import { mergeSessions } from '../../src/services/history.ts';
import { storage } from '../../src/services/storage.ts';
import { forgetBoard } from './savedBoard.ts';

type Saved = Pick<Collection, 'boxes' | 'sessions'> & { displayed: string[] | null };

// A day less than the server returns, so a clock that's a little off doesn't bring any back.
const KEEP_SESSIONS_FOR = 89 * 86_400_000;

const BATCH = 1000;
const sameOrder = (a: string[], b: string[] | null) => JSON.stringify(a) === JSON.stringify(b);

// Signed out: show the browser's own collection again.
export function GuestCollection() {
  const { state, dispatch } = useAppState();
  const { account } = state;
  useEffect(() => {
    if (account === null) return;
    storage.removeAccountCopies(account);
    void forgetBoard(account);
    dispatch({
      type: 'USE_COLLECTION',
      payload: { ...storage.getGuestCollection(), account: null },
    });
  }, [account, dispatch]);
  return null;
}

// Signed in: keep the account's collection and this device's the same. Each request sends the boxes
// and focus sessions the account doesn't have yet and brings back what it has, so a failed one is safe to repeat.
export function CollectionSync({
  onSessionLost,
  userId,
}: {
  onSessionLost: () => void;
  userId: string;
}) {
  const { state, dispatch } = useAppState();
  const { account, boxes, displayed, sessions } = state;
  const saved = useRef<Saved | null>(null);
  // The shelf order last agreed with the account. A different one here is a change to send.
  const agreed = useRef<string[] | null>(null);
  const sentSessions = useRef(new Set<string>());
  const syncing = useRef(false);

  const open = useEffectEvent(() => {
    const local = storage.getAccountCollection(userId);
    const guest = storage.claimGuestCollection(userId);
    const start = {
      boxes: mergeBoxes(local?.boxes ?? [], guest?.boxes ?? []),
      displayed: local?.displayed ?? guest?.displayed ?? [],
      sessions: mergeSessions(local?.sessions ?? [], guest?.sessions ?? []),
    };
    const stored = local ? storage.getAgreedShelf(userId) : undefined;
    agreed.current = stored === undefined ? start.displayed : stored;
    dispatch({ type: 'USE_COLLECTION', payload: { ...start, account: userId } });
  });
  useEffect(() => open(), [userId]);

  const unsent = () => {
    const known = new Map(saved.current?.boxes.map((box) => [box.id, box.figure]));
    return boxes.filter(({ figure, id }) => !known.has(id) || (figure && !known.get(id)));
  };
  const unsentSessions = () => sessions.filter(({ id }) => !sentSessions.current.has(id));
  const shelfChanged = () => saved.current !== null && !sameOrder(displayed, agreed.current);

  const receive = useEffectEvent((next: Saved, sentDisplayed: string[]) => {
    const changedHere =
      !sameOrder(displayed, sentDisplayed) || !sameOrder(displayed, agreed.current);
    const keepHere =
      next.displayed === null || (changedHere && !sameOrder(displayed, next.displayed));
    saved.current = next;
    agreed.current = next.displayed;
    storage.setAgreedShelf(userId, next.displayed);
    for (const { id } of next.sessions) sentSessions.current.add(id);
    dispatch({
      type: 'MERGE_COLLECTION',
      payload: {
        archived: sessions
          .filter(
            ({ endedAt, id }) =>
              sentSessions.current.has(id) && endedAt < Date.now() - KEEP_SESSIONS_FOR,
          )
          .map(({ id }) => id),
        boxes: next.boxes,
        sessions: next.sessions,
        ...(!keepHere && { displayed: next.displayed! }),
      },
    });
  });

  const sync = useEffectEvent(async () => {
    if (syncing.current || account !== userId) return;
    syncing.current = true;
    // The first request only asks what the account has, so opening the app doesn't send back
    // everything it already holds. What's missing goes out in the next one.
    const first = saved.current === null;
    const sending = first ? [] : unsentSessions().slice(0, BATCH);
    try {
      const response = await fetch('/api/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          boxes: first ? [] : unsent().slice(0, BATCH),
          sessions: sending,
          ...(shelfChanged() && { displayed }),
        }),
      });
      if (response.status === 401) return onSessionLost();
      if (!response.ok) throw new Error(`Collection sync failed: ${response.status}`);
      for (const { id } of sending) sentSessions.current.add(id);
      receive((await response.json()) as Saved, displayed);
    } catch (error) {
      // The next change, or returning to this tab, tries again.
      console.warn(error);
    } finally {
      syncing.current = false;
    }
  });

  const hasUnsent = () => unsent().length > 0 || unsentSessions().length > 0 || shelfChanged();
  const syncChanges = useEffectEvent(() => {
    if (saved.current === null || hasUnsent()) void sync();
  });

  // After signing out, this browser forgets the account's collection once the account has it all.
  const close = useEffectEvent(() => {
    if (saved.current && !hasUnsent()) {
      storage.removeAccountCollection(userId);
    }
  });
  useEffect(() => () => close(), []);

  useEffect(() => {
    syncChanges();
  }, [account, boxes, displayed, sessions]);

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
