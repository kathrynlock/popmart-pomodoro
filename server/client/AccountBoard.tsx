import * as stylex from '@stylexjs/stylex';
import { Component, Suspense, useEffect, useEffectEvent, useState, type ReactNode } from 'react';
import { useFateClient, useLiveView, useRequest, view } from 'react-fate';
import type { createFateClient } from 'react-fate/client';
import { auth } from 'void/client/react';
import { VoidFateClient } from 'void-fate/react';
import { storage } from '../../src/services/storage.ts';
import { GuestBoard, LocalBoardProvider } from '../../src/services/GuestBoard.tsx';
import { createReadOnlyBoard } from '../../src/services/tasks.ts';
import type { TaskBoard } from '../fate/server.ts';
import { breakpoints } from '../../src/styles/breakpoints.stylex.ts';
import { CollectionSync, GuestCollection } from './CollectionSync.tsx';
import { onSignInReturn, signInReturn, signInWithGoogle } from './googleSignIn.ts';
import { sessionCheckFailed } from './sessionCheck.ts';
import { boardPersistence, durableMutations, forgetBoard } from './savedBoard.ts';
import { PhoneAlerts } from './PhoneAlerts.tsx';
import { TimerSync } from './TimerSync.tsx';
import { useBoardChanges } from './useBoardChanges.ts';
import { useOfflinePictures } from './useOfflinePictures.ts';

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

// The Fate server runs a batch's operations concurrently, so two writes in flight could reach
// it out of order. One request at a time keeps every revision check meaningful.
//
// It also reports the first accepted live subscription. Fate catches up on missed changes when it
// reconnects, but not when it first connects, so a change saved after the board loaded and before
// it went live would stay hidden.
function createBoardConnection(attempt: number) {
  let previous: Promise<unknown> = Promise.resolve();
  let reportLive: () => void;
  const firstLive = new Promise<void>((resolve) => (reportLive = resolve));
  const serialFetch: typeof fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url.endsWith('/fate-live')) {
      const subscribed = fetch(input, init);
      void subscribed.then(({ ok }) => ok && reportLive()).catch(() => undefined);
      return subscribed;
    }
    const response = previous.then(() => fetch(input, init));
    previous = response.catch(() => undefined);
    return response;
  };
  return { attempt, fetch: serialFetch, firstLive };
}

// Read before React renders, so the last synced tasks are in the first paint. Neither is shown again
// once a session check says this page is signed out.
const lastAccount = storage.getLastAccount();
const lastBoard = (() => {
  const saved = storage.getAccountBoard();
  return saved && { account: saved.account, ...createReadOnlyBoard(saved.tasks) };
})();

export function AccountBoard({ children }: { children: ReactNode }) {
  useOfflinePictures();
  const session = auth.useSession();
  const user = session.data?.user;
  const checkFailed = sessionCheckFailed(session);
  const [signedOut, setSignedOut] = useState(false);
  if (!signedOut && !session.isPending && !user && !checkFailed) setSignedOut(true);

  // While signed out, the auth client is pending again on every check. That isn't a new visit.
  if (session.isPending && !signedOut) {
    if (!lastBoard) return <BoardSpace />;
    return (
      <>
        <AccountBar loading />
        <LastBoard userId={lastBoard.account}>{children}</LastBoard>
      </>
    );
  }
  // A failed check isn't a sign-out: open the board saved in this browser until a check works.
  const offline = !user && checkFailed && !signedOut;
  const userId = user?.id ?? (offline ? lastAccount : null);
  if (!userId) {
    return (
      <>
        <GuestCollection />
        <SignInBar onSignedIn={() => void session.refetch()} />
        <GuestBoard>{children}</GuestBoard>
      </>
    );
  }
  const onSessionLost = () => void session.refetch();
  return (
    <>
      <CollectionSync key={`collection-${userId}`} onSessionLost={onSessionLost} userId={userId} />
      {offline && <RetryOnFocus onRetry={onSessionLost} />}
      <SignedInBoard key={userId} email={user?.email} onSessionLost={onSessionLost} userId={userId}>
        {children}
      </SignedInBoard>
    </>
  );
}

type SignedInProps = {
  children: ReactNode;
  // Missing while the session can't be checked.
  email: string | undefined;
  onSessionLost: () => void;
  userId: string;
};

function SignedInBoard({ children, email, onSessionLost, userId }: SignedInProps) {
  const [{ attempt, fetch, firstLive }, setConnection] = useState(() => createBoardConnection(0));
  return (
    <BoardLoadBoundary
      email={email}
      lastBoard={<LastBoard userId={userId}>{children}</LastBoard>}
      onRetry={() => setConnection((last) => createBoardConnection(last.attempt + 1))}
    >
      <VoidFateClient
        key={attempt}
        durableMutations={durableMutations}
        fetch={fetch}
        persistence={boardPersistence}
        userId={userId}
      >
        <Suspense
          fallback={
            <>
              <AccountBar email={email} loading />
              <LastBoard userId={userId}>{children}</LastBoard>
            </>
          }
        >
          <SyncedBoard
            email={email}
            firstLive={firstLive}
            onSessionLost={onSessionLost}
            userId={userId}
          >
            {children}
          </SyncedBoard>
        </Suspense>
      </VoidFateClient>
    </BoardLoadBoundary>
  );
}

function SyncedBoard({
  children,
  email,
  firstLive,
  onSessionLost,
  userId,
}: SignedInProps & { firstLive: Promise<void> }) {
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
          <button disabled={importing} onClick={importGuest} {...stylex.props(styles.pillButton)}>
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

// Keeps a failed board load inside the board area, so the timer and shelf stay on screen.
// Retrying starts a fresh Fate client, since the old one keeps the failed request.
class BoardLoadBoundary extends Component<
  {
    children: ReactNode;
    email: string | undefined;
    lastBoard: ReactNode;
    onRetry: () => void;
  },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  retry = () => {
    this.props.onRetry();
    this.setState({ failed: false });
  };

  // The session check works again, so the board probably loads too.
  componentDidUpdate(before: { email: string | undefined }) {
    if (this.state.failed && !before.email && this.props.email) this.retry();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <AccountBar email={this.props.email} notice="Couldn't load your synced board.">
          <button onClick={this.retry} {...stylex.props(styles.pillButton)}>
            try again
          </button>
        </AccountBar>
        {this.props.lastBoard}
      </>
    );
  }
}

function AccountBar({
  children,
  email,
  loading = false,
  notice,
  offline = false,
  onDismiss,
  onRetry,
  waiting = 0,
}: {
  children?: ReactNode;
  // Missing until the account is known.
  email?: string;
  // The loaded board replaces this bar, which would drop a confirmation that was already open.
  loading?: boolean;
  notice?: string | null;
  // The session couldn't be checked, so there's no account to sign out of or delete yet.
  offline?: boolean;
  onDismiss?: () => void;
  onRetry?: () => void;
  // Task changes the account doesn't have yet.
  waiting?: number;
}) {
  const [deleting, setDeleting] = useState(false);
  return (
    <div {...stylex.props(styles.bar)}>
      <AboutLinks />
      {offline && (
        <>
          <span role="status" {...stylex.props(styles.notice)}>
            Couldn't reach the sync server. You can keep going, and your changes sync later.
          </span>
          <button onClick={onRetry} {...stylex.props(styles.pillButton)}>
            try again
          </button>
        </>
      )}
      {notice && (
        <span role="status" {...stylex.props(styles.notice)}>
          {notice}
          {onDismiss && (
            <button onClick={onDismiss} title="dismiss" {...stylex.props(styles.dismissButton)}>
              ×
            </button>
          )}
        </span>
      )}
      {deleting ? (
        <DeleteAccount onCancel={() => setDeleting(false)} />
      ) : (
        <>
          {children}
          <span {...stylex.props(styles.label, styles.account)}>
            {waiting
              ? `☁ ${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting to sync`
              : email
                ? `☁ synced as ${email}`
                : offline
                  ? '☁ offline'
                  : '☁ syncing…'}
          </span>
          <button
            disabled={!email}
            onClick={() => void auth.signOut()}
            {...stylex.props(styles.pillButton)}
          >
            sign out
          </button>
          <button
            disabled={loading || !email}
            onClick={() => setDeleting(true)}
            {...stylex.props(styles.textButton)}
          >
            delete account
          </button>
        </>
      )}
    </div>
  );
}

function DeleteAccount({ onCancel }: { onCancel: () => void }) {
  const session = auth.useSession();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    setFailed(false);
    const { error } = await auth.deleteUser().catch((error: unknown) => ({ error }));
    setBusy(false);
    if (error) {
      setFailed(true);
      return;
    }
    storage.releaseGuestCollection();
    if (session.data) await forgetBoard(session.data.user.id, { discardPending: true });
    void session.refetch();
  };

  return (
    <>
      <span role="alert" {...stylex.props(styles.notice)}>
        {failed
          ? "That didn't work, so your account is still here. Please try again."
          : "Delete your account, synced tasks, figures and focus history? This can't be undone."}
      </span>
      <button disabled={busy} onClick={onCancel} {...stylex.props(styles.pillButton)}>
        keep it
      </button>
      <button
        disabled={busy}
        onClick={() => void confirm()}
        {...stylex.props(styles.pillButton, styles.dangerButton)}
      >
        delete for good
      </button>
    </>
  );
}

function AboutLinks() {
  return (
    <span {...stylex.props(styles.about)}>
      <span {...stylex.props(styles.tagline)}>
        Focus Friends: a focus timer, task board and collectible shelf ·{' '}
      </span>
      <a href="/privacy" {...stylex.props(styles.aboutLink)}>
        privacy
      </a>{' '}
      ·{' '}
      <a href="/terms" {...stylex.props(styles.aboutLink)}>
        terms
      </a>
    </span>
  );
}

// The auth client checks again on visibilitychange and `online`. This adds window focus.
function RetryOnFocus({ onRetry }: { onRetry: () => void }) {
  const retry = useEffectEvent(onRetry);
  useEffect(() => {
    const onFocus = () => retry();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  return null;
}

function SignInBar({ onSignedIn }: { onSignedIn: () => void }) {
  const [failed, setFailed] = useState(signInReturn?.failed ?? false);
  const [busy, setBusy] = useState(false);
  const signedIn = useEffectEvent(onSignedIn);

  useEffect(
    () =>
      onSignInReturn((result) => {
        setFailed(result.failed);
        if (!result.failed) signedIn();
      }),
    [],
  );

  const start = async () => {
    setBusy(true);
    setFailed(false);
    const result = await signInWithGoogle().catch(() => ({ failed: true }));
    setBusy(false);
    setFailed(result.failed);
  };

  return (
    <div {...stylex.props(styles.bar)}>
      <AboutLinks />
      {failed && (
        <span role="alert" {...stylex.props(styles.notice)}>
          Google sign-in didn't finish. Please try again.
        </span>
      )}
      <span {...stylex.props(styles.label, styles.tagline)}>☁ sync your devices</span>
      <button
        disabled={busy}
        onClick={() => void start()}
        {...stylex.props(styles.pillButton, styles.googleButton)}
      >
        <GoogleLogo />
        Continue with Google
      </button>
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg aria-hidden height="16" viewBox="0 0 48 48" width="16">
      <path
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
        fill="#EA4335"
      />
      <path
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
        fill="#4285F4"
      />
      <path
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
        fill="#FBBC05"
      />
      <path
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
        fill="#34A853"
      />
    </svg>
  );
}

// The tasks from the last visit, until the account's own arrive. They can't be changed yet, because
// a change needs the account's current revision.
function LastBoard({ children, userId }: { children: ReactNode; userId: string }) {
  if (lastBoard?.account !== userId) return <BoardSpace />;
  return (
    <div inert {...stylex.props(styles.lastBoard)}>
      <LocalBoardProvider board={lastBoard}>{children}</LocalBoardProvider>
    </div>
  );
}

function BoardSpace() {
  return <main {...stylex.props(styles.boardSpace)} />;
}

const styles = stylex.create({
  bar: {
    position: 'relative',
    zIndex: 3,
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: '8px',
    width: '100%',
    maxWidth: '1320px',
    margin: '0 auto',
    padding: {
      default: '6px 40px 0',
      [breakpoints.mobile]: '4px 16px 0',
    },
    flexShrink: 0,
  },
  label: {
    color: '#B29BB8',
    fontSize: '13px',
    fontWeight: 800,
  },
  // On a phone the address gets a row of its own, so the board doesn't move when it appears.
  account: {
    order: { default: null, [breakpoints.mobile]: 1 },
    flexBasis: { default: null, [breakpoints.mobile]: '100%' },
    overflow: 'hidden',
    textAlign: 'right',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  pillButton: {
    border: 'none',
    cursor: 'pointer',
    background: '#fff',
    color: '#9B84A6',
    borderRadius: '14px',
    padding: '8px 14px',
    fontSize: '13px',
    fontWeight: 900,
    boxShadow: '0 3px 8px rgba(74, 59, 82, 0.08)',
  },
  textButton: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: '#8D7596',
    padding: '8px 4px',
    fontSize: '12px',
    fontWeight: 800,
    textDecoration: 'underline',
  },
  dangerButton: {
    background: '#B8395B',
    color: '#fff',
  },
  about: {
    marginRight: 'auto',
    color: '#8D7596',
    fontSize: '12px',
    fontWeight: 700,
  },
  tagline: {
    display: { default: 'inline', [breakpoints.mobile]: 'none' },
  },
  aboutLink: {
    color: 'inherit',
    paddingBlock: '4px',
  },
  googleButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    color: '#4A3B52',
  },
  notice: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '6px',
    background: '#FFF8F0',
    color: '#B0703A',
    borderRadius: '14px',
    padding: '7px 12px',
    fontSize: '13px',
    fontWeight: 800,
  },
  dismissButton: {
    border: 'none',
    cursor: 'pointer',
    background: 'transparent',
    color: 'inherit',
    fontSize: '15px',
    fontWeight: 900,
    lineHeight: 1,
  },
  lastBoard: {
    display: 'contents',
  },
  boardSpace: {
    flex: '1 1 auto',
  },
});
