import * as stylex from '@stylexjs/stylex';
import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { useFateClient, useLiveView, useRequest, view } from 'react-fate';
import type { createFateClient } from 'react-fate/client';
import { VoidFateClient } from 'void-fate/react';
import { LocalBoardProvider } from '../../src/services/GuestBoard.tsx';
import { storage } from '../../src/services/storage.ts';
import type { TaskBoard } from '../fate/server.ts';
import { AccountBar } from './AccountBar.tsx';
import { barStyles } from './barStyles.ts';
import { PhoneAlerts } from './PhoneAlerts.tsx';
import { boardPersistence, durableMutations } from './savedBoard.ts';
import { TimerSync } from './TimerSync.tsx';
import { useBoardChanges } from './useBoardChanges.ts';

type AccountClient = ReturnType<typeof createFateClient>;

const boardRequest = {
  board: {
    view: view<TaskBoard>()({ guestImports: true, revision: true, tasks: true, timer: true }),
  },
};

const timerView = view<TaskBoard>()({ timer: true });

const GUEST_BOARD_KEY = 'focus-friends-guest-board';

function readGuestBoardId() {
  try {
    return localStorage.getItem(GUEST_BOARD_KEY);
  } catch {
    return null;
  }
}

// The id is stored before the import is sent, so a retry after a lost response reuses it.
function rememberGuestBoardId() {
  const id = readGuestBoardId() ?? crypto.randomUUID();
  try {
    localStorage.setItem(GUEST_BOARD_KEY, id);
  } catch {
    // Without storage there is no guest board to import.
  }
  return id;
}

const persist = { maxAge: boardPersistence.maxAge };

const refreshBoard = (client: AccountClient) =>
  client.request(boardRequest, { mode: 'network-only', persist }).then(
    () => true,
    () => false,
  );

type SyncedBoardProps = {
  children: ReactNode;
  // Missing while the session can't be checked.
  email: string | undefined;
  onSessionLost: () => void;
  // Settles once live updates have started.
  firstLive: Promise<void>;
  userId: string;
};

// The signed-in board and everything it syncs with. AccountBoard loads this file only for an account,
// so someone who isn't signed in doesn't wait for the sync client.
export default function SyncedBoardWithClient({
  fetch,
  loading,
  ...board
}: SyncedBoardProps & { fetch: typeof globalThis.fetch; loading: ReactNode }) {
  return (
    <VoidFateClient
      durableMutations={durableMutations}
      fetch={fetch}
      persistence={boardPersistence}
      userId={board.userId}
    >
      <Suspense fallback={loading}>
        <SyncedBoard {...board} />
      </Suspense>
    </VoidFateClient>
  );
}

function SyncedBoard({ children, email, firstLive, onSessionLost, userId }: SyncedBoardProps) {
  // Fate types this hook for the signed-out board, which has no server mutations.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion, quality/no-chained-type-assertions
  const client = useFateClient() as unknown as AccountClient;
  const boardRef = client.ref('TaskBoard', userId, boardRequest.board.view);
  // The board saved in this browser shows first, and the account's replaces it when it arrives.
  useRequest(boardRequest, { mode: 'stale-while-revalidate', persist });
  const board = useLiveView(boardRequest.board.view, boardRef);
  const [notice, setNotice] = useState<string | null>(null);
  const [guestTasks] = useState(() => storage.getTasks());
  const [guestBoardId, setGuestBoardId] = useState(readGuestBoardId);
  const [importing, setImporting] = useState(false);

  const { board: shown, waiting } = useBoardChanges({
    client,
    onRefused: setNotice,
    onUnreachable: onSessionLost,
    reload: () => refreshBoard(client),
    savedTasks: () => client.peekView(boardRequest.board.view, boardRef)?.data.tasks ?? board.tasks,
    tasks: board.tasks,
    userId,
  });
  // Signing out unmounts this board; closing the page doesn't.
  useEffect(() => () => storage.removeAccountCopies(userId), [userId]);

  useEffect(() => {
    void firstLive.then(() => refreshBoard(client));
  }, [client, firstLive]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refreshBoard(client);
    };
    window.addEventListener('focus', refreshWhenVisible);
    // Fate doesn't retry a live update whose fetch failed while the device was offline.
    window.addEventListener('online', refreshWhenVisible);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.removeEventListener('focus', refreshWhenVisible);
      window.removeEventListener('online', refreshWhenVisible);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [client]);

  // The session check works again, so the account can answer too.
  const offline = !email;
  useEffect(() => {
    if (offline) return;
    client.persistence?.retry();
    void refreshBoard(client);
  }, [client, offline]);

  const importGuest = async () => {
    if (!guestTasks) return;
    const importId = rememberGuestBoardId();
    setGuestBoardId(importId);
    setImporting(true);
    try {
      const { error } = await client.mutations.board.importGuest({
        input: { importId, tasks: guestTasks },
        view: boardRequest.board.view,
      });
      if (error) setNotice(error.message);
    } catch (error) {
      console.error('Guest import failed:', error);
      setNotice("Couldn't reach the sync server, so your tasks weren't brought over yet.");
      onSessionLost();
      await refreshBoard(client);
    }
    setImporting(false);
  };

  const canImport =
    !!guestTasks?.length && !(guestBoardId && board.guestImports.includes(guestBoardId));

  return (
    <>
      <AccountBar
        email={email}
        notice={notice}
        offline={offline}
        onDismiss={() => setNotice(null)}
        onRetry={onSessionLost}
        waiting={waiting}
      >
        {canImport && !offline && (
          <button
            disabled={importing}
            onClick={() => void importGuest()}
            {...stylex.props(barStyles.pillButton)}
          >
            bring over {guestTasks.length} {guestTasks.length === 1 ? 'task' : 'tasks'} from this
            browser
          </button>
        )}
      </AccountBar>
      <TimerSync
        saved={board.timer}
        send={(timer) =>
          client.mutations.board.setTimer({ input: { id: userId, timer }, view: timerView })
        }
        userId={userId}
      />
      {!offline && (
        <PhoneAlerts
          onFail={() =>
            setNotice("Couldn't turn on alerts for this phone. Reopen the app to try again.")
          }
        />
      )}
      <LocalBoardProvider board={shown}>{children}</LocalBoardProvider>
    </>
  );
}
