import * as stylex from '@stylexjs/stylex';
import {
  Component,
  Suspense,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useFateClient, useLiveView, useRequest, view } from 'react-fate';
import type { createFateClient } from 'react-fate/client';
import { auth } from 'void/client/react';
import { VoidFateClient } from 'void-fate/react';
import { storage } from '../../src/services/storage.ts';
import { GuestBoard, LocalBoardProvider } from '../../src/services/GuestBoard.tsx';
import { createReadOnlyBoard, type TaskChange } from '../../src/services/tasks.ts';
import type { Task } from '../../src/types/index.ts';
import type { TaskBoard } from '../fate/server.ts';
import { breakpoints } from '../../src/styles/breakpoints.stylex.ts';
import { CollectionSync, GuestCollection } from './CollectionSync.tsx';
import { onSignInReturn, signInReturn, signInWithGoogle } from './googleSignIn.ts';
import { sessionCheckFailed } from './sessionCheck.ts';
import { TimerSync } from './TimerSync.tsx';

type AccountClient = ReturnType<typeof createFateClient>;
type MutationResponse = Promise<{ error?: Error }>;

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

const refreshBoard = (client: AccountClient) =>
  client.request(boardRequest, { mode: 'network-only' }).catch(() => undefined);

const applyChanges = (tasks: Task[], changes: TaskChange[]) =>
  changes.reduce((next, change) => change(next), tasks);

// The words the server uses when it refuses a save because another device saved first.
const changedElsewhere = 'Your board changed on another device, so this is the latest version.';

const sameTasks = (a: Task[], b: Task[]) =>
  a.length === b.length &&
  a.every(
    ({ desc, id, status, title }, index) =>
      id === b[index].id &&
      title === b[index].title &&
      desc === b[index].desc &&
      status === b[index].status,
  );

// Changes the server hasn't confirmed: the ones in the save in flight, built on revision `base`,
// and the ones made since, which wait for the next save.
type Unsaved = {
  idle: Array<() => void>;
  sending: { base: number; changes: TaskChange[] } | null;
  waiting: TaskChange[];
};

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
  // Not a sign-out: keep the account's collection and last board, read-only, until a check works.
  if (!user && checkFailed && lastAccount && !signedOut) {
    return (
      <>
        <SessionRetry onRetry={() => void session.refetch()} />
        <LastBoard userId={lastAccount}>{children}</LastBoard>
      </>
    );
  }
  if (!user) {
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
      <CollectionSync
        key={`collection-${user.id}`}
        onSessionLost={onSessionLost}
        userId={user.id}
      />
      <SignedInBoard
        key={user.id}
        email={user.email}
        onSessionLost={onSessionLost}
        userId={user.id}
      >
        {children}
      </SignedInBoard>
    </>
  );
}

type SignedInProps = {
  children: ReactNode;
  email: string;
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
      <VoidFateClient key={attempt} fetch={fetch} userId={userId}>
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
  useRequest(boardRequest);
  const board = useLiveView(boardRequest.board.view, boardRef);
  const [notice, setNotice] = useState<string | null>(null);
  const [guestTasks] = useState(() => storage.getTasks());
  const [guestBoardId, setGuestBoardId] = useState(readGuestBoardId);
  const [importing, setImporting] = useState(false);
  // The board on screen is a local copy: the saved board plus the changes not saved yet.
  const [shown] = useState(() => createReadOnlyBoard(board.tasks).client);
  const unsaved = useRef<Unsaved>({ idle: [], sending: null, waiting: [] });

  const savedBoard = () => client.peekView(boardRequest.board.view, boardRef)?.data;

  // A revision newer than the one the save in flight was built on either holds that save or
  // comes from another device, which the save can't land on. Either way its changes stop showing.
  const show = () => {
    const saved = savedBoard();
    if (!saved) return;
    const { sending, waiting } = unsaved.current;
    const pending =
      sending && saved.revision <= sending.base ? [...sending.changes, ...waiting] : waiting;
    void shown.mutations.board.replaceTasks({ input: applyChanges(saved.tasks, pending) });
  };

  const showSaved = useEffectEvent(show);
  useEffect(() => showSaved(), [board.revision, board.tasks]);
  useEffect(() => storage.setAccountTasks(userId, board.tasks), [board.tasks, userId]);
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

  // On a failure, reload the saved board and say why. Resolves to true when the change was saved.
  const settle = async (pending: MutationResponse, landed?: () => boolean) => {
    try {
      const { error } = await pending;
      if (!error) return true;
      // Changes made while the board reloads are dropped with the others, so say so afterwards.
      await refreshBoard(client);
      setNotice(error.message);
    } catch (error) {
      console.error('Task sync failed:', error);
      onSessionLost();
      await refreshBoard(client);
      if (landed?.()) return true;
      setNotice("Couldn't reach the sync server, so this is your last saved board.");
    }
    return false;
  };

  // One save at a time. Changes made while a save is in flight wait, and the next save sends them
  // together, applied to the board the server confirmed. Each save names the revision it was
  // built on, so the server refuses it if another device saved first.
  const send = () => {
    const state = unsaved.current;
    const saved = savedBoard();
    if (state.sending || !saved) return;
    if (!state.waiting.length) {
      for (const resolve of state.idle.splice(0)) resolve();
      return;
    }
    const sending = { base: saved.revision, changes: state.waiting };
    const tasks = applyChanges(saved.tasks, sending.changes);
    state.sending = sending;
    state.waiting = [];
    // The waiting changes were made on the board this save makes, so only that board can take them.
    // The answer to a save can already hold another device's next one, and an answer that was
    // lost leaves only the reloaded board to go by.
    const landed = () => {
      const now = savedBoard();
      return now?.revision === saved.revision + 1 && sameTasks(now.tasks, tasks);
    };
    const pending = client.mutations.board.replaceTasks({
      input: { id: userId, revision: saved.revision, tasks },
      view: boardRequest.board.view,
    });
    void settle(pending, landed).then((ok) => {
      state.sending = null;
      if (!landed()) {
        // A failed save already has its notice.
        if (ok && state.waiting.length) setNotice(changedElsewhere);
        state.waiting = [];
      }
      show();
      send();
    });
  };

  const write = (change: TaskChange) => {
    unsaved.current.waiting.push(change);
    show();
    send();
  };

  const importGuest = async () => {
    if (!guestTasks) return;
    const importId = rememberGuestBoardId();
    setGuestBoardId(importId);
    setImporting(true);
    // Changes saved after the import would be built on the board before it, so save them first.
    const state = unsaved.current;
    if (state.sending) await new Promise<void>((resolve) => state.idle.push(resolve));
    await settle(
      client.mutations.board.importGuest({
        input: { importId, tasks: guestTasks },
        view: boardRequest.board.view,
      }),
    );
    setImporting(false);
  };

  const canImport =
    !!guestTasks?.length && !(guestBoardId && board.guestImports.includes(guestBoardId));

  return (
    <>
      <AccountBar email={email} notice={notice} onDismiss={() => setNotice(null)}>
        {canImport && (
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
      <LocalBoardProvider board={{ client: shown, write }}>{children}</LocalBoardProvider>
    </>
  );
}

// Keeps a failed board load inside the board area, so the timer and shelf stay on screen.
// Retrying starts a fresh Fate client, since the old one keeps the failed request.
class BoardLoadBoundary extends Component<
  { children: ReactNode; email: string; lastBoard: ReactNode; onRetry: () => void },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <>
        <AccountBar email={this.props.email} notice="Couldn't load your synced board.">
          <button
            onClick={() => {
              this.props.onRetry();
              this.setState({ failed: false });
            }}
            {...stylex.props(styles.pillButton)}
          >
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
  onDismiss,
}: {
  children?: ReactNode;
  // Missing until the account is known.
  email?: string;
  // The loaded board replaces this bar, which would drop a confirmation that was already open.
  loading?: boolean;
  notice?: string | null;
  onDismiss?: () => void;
}) {
  const [deleting, setDeleting] = useState(false);
  return (
    <div {...stylex.props(styles.bar)}>
      <AboutLinks />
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
            {email ? `☁ synced as ${email}` : '☁ syncing…'}
          </span>
          <button
            disabled={!email}
            onClick={() => void auth.signOut()}
            {...stylex.props(styles.pillButton)}
          >
            sign out
          </button>
          <button
            disabled={loading}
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

// The auth client checks again on visibilitychange and `online`. This adds window focus and a button.
function SessionRetry({ onRetry }: { onRetry: () => void }) {
  const retry = useEffectEvent(onRetry);
  useEffect(() => {
    const onFocus = () => retry();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  return (
    <AccountBar
      loading
      notice="Couldn't reach the sync server, so your board is read-only for now."
    >
      <button onClick={onRetry} {...stylex.props(styles.pillButton)}>
        try again
      </button>
    </AccountBar>
  );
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
