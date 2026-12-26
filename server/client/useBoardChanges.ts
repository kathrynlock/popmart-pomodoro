import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import { type PersistenceSnapshot, type useFateClient, view } from 'react-fate';
import { isKeyedChange, storage } from '../../src/state/storage.ts';
import { applyChange, type TaskChange } from '../../src/board/taskChanges.ts';
import { createReadOnlyBoard } from '../../src/board/tasks.ts';
import type { Task } from '../../src/state/types.ts';
import type { TaskBoard } from '../fate/server.ts';

type AccountClient = ReturnType<typeof useFateClient>;

const nothingQueued: PersistenceSnapshot['mutations'] = [];

const useOnline = () =>
  useSyncExternalStore(
    (changed) => {
      window.addEventListener('online', changed);
      window.addEventListener('offline', changed);
      return () => {
        window.removeEventListener('online', changed);
        window.removeEventListener('offline', changed);
      };
    },
    () => navigator.onLine,
  );

// Only the id comes back, so the server's receipts hold no tasks.
const idView = view<TaskBoard>()({ id: true });

// The board on screen: the account's saved board with this browser's unsent changes on top. Fate
// keeps the changes in the browser and sends them in order, now or when the connection is back.
export function useBoardChanges({
  client,
  onRefused,
  onUnreachable,
  reload,
  savedTasks,
  tasks,
  userId,
}: {
  client: AccountClient;
  onRefused: (message: string) => void;
  onUnreachable: () => void;
  // Loads the saved board. Resolves to whether that worked.
  reload: () => Promise<boolean>;
  savedTasks: () => Task[];
  tasks: Task[];
  userId: string;
}) {
  const [shown] = useState(() => createReadOnlyBoard(tasks).list);
  // Changes that may not be in `tasks` yet, oldest first. One that was sent stays until the saved
  // board has been loaded again, or it would disappear for a moment.
  const changes = useRef(new Map<string, { change: TaskChange; sent: boolean }>());
  const inQueue = useRef(new Set<string>());
  const reloading = useRef(false);
  const lastError = useRef<string | undefined>(undefined);
  // After signing out, a change that stops waiting must not write the board back to the browser.
  const open = useRef(true);

  const { persistence } = client;
  const [subscribe] = useState(
    () => (changed: () => void) => persistence?.subscribe(changed) ?? (() => {}),
  );
  const queue = useSyncExternalStore(
    subscribe,
    () => persistence?.getSnapshot().mutations ?? nothingQueued,
  );
  const online = useOnline();

  // Reads the saved board fresh each time, because these also run long after a render.
  const show = () => {
    if (!open.current) return;
    const next = [...changes.current.values()].reduce(
      (board, { change }) => applyChange(board, change),
      savedTasks(),
    );
    shown.set(next);
    storage.setAccountTasks(userId, next);
  };

  // Once everything is sent, one load of the saved board covers all of it.
  const settle = async () => {
    const all = [...changes.current];
    if (reloading.current || !all.length || all.some(([, { sent }]) => !sent)) return;
    reloading.current = true;
    const loaded = await reload();
    reloading.current = false;
    if (!loaded) return;
    for (const [key] of all) changes.current.delete(key);
    show();
    void settle();
  };

  const follow = useEffectEvent(() => {
    const queued = new Set<string>();
    let error: string | undefined;
    for (const item of queue) {
      if (item.name !== 'board.changeTasks') continue;
      if (item.status === 'failed') {
        onRefused(
          item.failureReason === 'expired'
            ? 'A change waited too long to sync, so it was dropped.'
            : (item.error ?? "A change couldn't be saved, so it was dropped."),
        );
        persistence?.discard(item.id).catch(() => undefined);
        continue;
      }
      if (!isKeyedChange(item.input)) continue;
      const { change, key } = item.input;
      queued.add(key);
      error ??= item.error;
      // From before a reload, or from another tab.
      if (!changes.current.has(key)) changes.current.set(key, { change, sent: false });
      inQueue.current.add(key);
      storage.removeUnstored(userId, key);
    }
    for (const key of inQueue.current) {
      if (queued.has(key)) continue;
      inQueue.current.delete(key);
      const left = changes.current.get(key);
      if (left) left.sent = true;
    }
    if (error && error !== lastError.current) onUnreachable();
    lastError.current = error;
    show();
    void settle();
  });

  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);
  useEffect(() => follow(), [queue, tasks]);

  const send = (change: TaskChange, key: string) => {
    const entry = { change, sent: false };
    changes.current.set(key, entry);
    show();
    // Without browser storage the change can still be sent right away.
    const durable = persistence && persistence.getSnapshot().status !== 'error';
    client.mutations.board
      .changeTasks({
        input: { change, id: userId, key },
        view: idView,
        ...(!durable && { persist: false }),
      })
      .then(
        ({ error }) => {
          entry.sent = true;
          storage.removeUnstored(userId, key);
          if (error) onRefused(error.message);
        },
        (error: unknown) => {
          // Still in the queue: this page stopped waiting for it, and it's sent later.
          if (!open.current || inQueue.current.has(key)) return;
          entry.sent = true;
          storage.removeUnstored(userId, key);
          console.error('Task sync failed:', error);
          onRefused("Couldn't reach the sync server, so your last change wasn't saved.");
          onUnreachable();
        },
      )
      .finally(() => {
        show();
        void settle();
      });
  };

  const write = (change: TaskChange) => {
    const key = crypto.randomUUID();
    storage.addUnstored(userId, { change, key });
    send(change, key);
  };

  // Left by a page that closed too soon. `follow` ran first, so the ones Fate has are known.
  const sendLeftOver = useEffectEvent(() => {
    for (const { change, key } of storage.getUnstored(userId)) {
      if (!changes.current.has(key)) send(change, key);
    }
  });
  useEffect(() => sendLeftOver(), []);

  const unsent = queue.filter(({ status }) => status !== 'failed');
  const waiting = !online || unsent.some(({ error }) => error) ? unsent.length : 0;
  return { board: { list: shown, write }, waiting };
}
