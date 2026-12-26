import * as stylex from '@stylexjs/stylex';
import { Suspense, use, useEffect, useState, type ReactNode } from 'react';
import { useFateClient, useLiveView, useRequest, view } from 'react-fate';
import { VoidFateClient } from 'void-fate/react';
import { onReturn } from '../../src/state/onReturn.ts';
import { LocalBoardProvider } from '../../src/board/GuestBoard.tsx';
import { thisDevice } from '../../src/timer/alerts.ts';
import { storage } from '../../src/state/storage.ts';
import type { TaskBoard } from '../fate/server.ts';
import { AccountBar } from './AccountBar.tsx';
import { barStyles } from './barStyles.ts';
import { PhoneAlerts } from './PhoneAlerts.tsx';
import { boardPersistence, durableMutations } from './savedBoard.ts';
import { TimerSync } from './TimerSync.tsx';
import { useBoardChanges } from './useBoardChanges.ts';
import { useGuestImport } from './useGuestImport.ts';

type AccountClient = ReturnType<typeof useFateClient>;
type FatePersistence = NonNullable<AccountClient['persistence']>;

const boardRequest = {
  board: {
    view: view<TaskBoard>()({ guestImports: true, revision: true, tasks: true, timer: true }),
  },
};

const timerView = view<TaskBoard>()({ timer: true });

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

// Fate opening what it stored in this browser. Settles even if it can't.
const restores = new WeakMap<FatePersistence, Promise<unknown>>();
function restored(persistence: FatePersistence) {
  const restore = restores.get(persistence) ?? persistence.ready.catch(() => undefined);
  restores.set(persistence, restore);
  return restore;
}

function SyncedBoard({ children, email, firstLive, onSessionLost, userId }: SyncedBoardProps) {
  const client = useFateClient();
  const { persistence } = client;
  // Until then, a request that fails at once, as it does offline, is sent again on every render:
  // hundreds of times while the app opens.
  if (persistence?.getSnapshot().status === 'restoring') use(restored(persistence));
  const boardRef = client.ref('TaskBoard', userId, boardRequest.board.view);
  // The board saved in this browser shows first, and the account's replaces it when it arrives.
  useRequest(boardRequest, { mode: 'stale-while-revalidate', persist });
  const board = useLiveView(boardRequest.board.view, boardRef);
  const [notice, setNotice] = useState<string | null>(null);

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

  // Fate doesn't retry a live update whose fetch failed while the device was offline.
  useEffect(() => onReturn(() => void refreshBoard(client)), [client]);

  // The session check works again, so the account can answer too.
  const offline = !email;
  useEffect(() => {
    if (offline) return;
    client.persistence?.retry();
    void refreshBoard(client);
  }, [client, offline]);

  const guestImport = useGuestImport({
    imported: board.guestImports,
    onRefused: setNotice,
    onUnreachable: () => {
      onSessionLost();
      return refreshBoard(client);
    },
    send: (input) => client.mutations.board.importGuest({ input, view: boardRequest.board.view }),
  });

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
        {guestImport && !offline && (
          <button
            disabled={guestImport.importing}
            onClick={() => void guestImport.start()}
            {...stylex.props(barStyles.pillButton)}
          >
            bring over {guestImport.count} {guestImport.count === 1 ? 'task' : 'tasks'} from this{' '}
            {thisDevice}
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
