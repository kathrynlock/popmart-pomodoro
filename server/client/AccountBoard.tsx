import * as stylex from '@stylexjs/stylex';
import { Component, Suspense, useEffect, useState, type ReactNode } from 'react';
import { useFateClient, useLiveView, useRequest, view } from 'react-fate';
import type { createFateClient } from 'react-fate/client';
import { auth } from 'void/client/react';
import { VoidFateClient } from 'void-fate/react';
import { storage } from '../../src/services/storage.ts';
import { GuestBoard } from '../../src/services/GuestBoard.tsx';
import { BoardWriter, type TaskChange } from '../../src/services/tasks.ts';
import type { TaskBoard } from '../fate/server.ts';
import { breakpoints } from '../../src/styles/breakpoints.stylex.ts';

type AccountClient = ReturnType<typeof createFateClient>;
type MutationResponse = Promise<{ error?: Error }>;

const boardRequest = {
  board: { view: view<TaskBoard>()({ guestImports: true, revision: true, tasks: true }) },
};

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

export function AccountBoard({ children }: { children: ReactNode }) {
  const session = auth.useSession();
  const user = session.data?.user;

  if (session.isPending) return <BoardSpace />;
  if (!user) {
    return (
      <>
        <SignInBar />
        <GuestBoard>{children}</GuestBoard>
      </>
    );
  }
  return (
    <SignedInBoard
      key={user.id}
      email={user.email}
      onSessionLost={() => void session.refetch()}
      userId={user.id}
    >
      {children}
    </SignedInBoard>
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
      onRetry={() => setConnection((last) => createBoardConnection(last.attempt + 1))}
    >
      <VoidFateClient key={attempt} fetch={fetch} userId={userId}>
        <Suspense
          fallback={
            <>
              <AccountBar email={email} />
              <BoardSpace />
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

  // Fate rolls back the optimistic change on any failure; reload the saved board and say why.
  const settle = async (pending: MutationResponse) => {
    try {
      const { error } = await pending;
      if (!error) return;
      setNotice(error.message);
    } catch (error) {
      console.error('Task sync failed:', error);
      setNotice("Couldn't reach the sync server, so this is your last saved board.");
      onSessionLost();
    }
    await refreshBoard(client);
  };

  const write = (change: TaskChange) => {
    const current = client.peekView(boardRequest.board.view, boardRef)?.data;
    if (!current) return;
    void settle(
      client.mutations.board.replaceTasks({
        input: { id: userId, revision: current.revision, tasks: change(current.tasks) },
        optimistic: ({ revision, tasks }) =>
          revision === undefined || tasks === undefined
            ? undefined
            : { revision: revision + 1, tasks: change(tasks) },
        view: boardRequest.board.view,
      }),
    );
  };

  const importGuest = async () => {
    if (!guestTasks) return;
    const importId = rememberGuestBoardId();
    setGuestBoardId(importId);
    setImporting(true);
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
      <BoardWriter value={write}>{children}</BoardWriter>
    </>
  );
}

// Keeps a failed board load inside the board area, so the timer and shelf stay on screen.
// Retrying starts a fresh Fate client, since the old one keeps the failed request.
class BoardLoadBoundary extends Component<
  { children: ReactNode; email: string; onRetry: () => void },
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
        <BoardSpace />
      </>
    );
  }
}

function AccountBar({
  children,
  email,
  notice,
  onDismiss,
}: {
  children?: ReactNode;
  email: string;
  notice?: string | null;
  onDismiss?: () => void;
}) {
  return (
    <div {...stylex.props(styles.bar)}>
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
      {children}
      <span {...stylex.props(styles.label)}>☁ synced as {email}</span>
      <button onClick={() => void auth.signOut()} {...stylex.props(styles.pillButton)}>
        sign out
      </button>
    </div>
  );
}

function SignInBar() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (mode: 'sign-in' | 'sign-up') => {
    setBusy(true);
    setError(null);
    const { error } =
      mode === 'sign-in'
        ? await auth.signIn.email({ email, password })
        : await auth.signUp.email({ email, name: email.split('@')[0], password });
    setBusy(false);
    if (error) setError(error.message ?? 'That did not work. Please try again.');
  };

  if (!open) {
    return (
      <div {...stylex.props(styles.bar)}>
        <button onClick={() => setOpen(true)} {...stylex.props(styles.pillButton)}>
          ☁ sign in to sync
        </button>
      </div>
    );
  }

  return (
    <form
      {...stylex.props(styles.bar)}
      onSubmit={(event) => {
        event.preventDefault();
        void submit('sign-in');
      }}
    >
      <span {...stylex.props(styles.label)}>preview accounts · no emails are sent</span>
      <input
        aria-label="email"
        autoComplete="email"
        onChange={(event) => setEmail(event.target.value)}
        placeholder="email"
        required
        {...stylex.props(styles.field)}
        type="email"
        value={email}
      />
      <input
        aria-label="password"
        autoComplete="current-password"
        minLength={8}
        onChange={(event) => setPassword(event.target.value)}
        placeholder="password"
        required
        {...stylex.props(styles.field)}
        type="password"
        value={password}
      />
      <button
        disabled={busy}
        {...stylex.props(styles.pillButton, styles.primaryButton)}
        type="submit"
      >
        sign in
      </button>
      <button
        disabled={busy}
        onClick={(event) => {
          if (!event.currentTarget.form?.reportValidity()) return;
          void submit('sign-up');
        }}
        {...stylex.props(styles.pillButton)}
        type="button"
      >
        create account
      </button>
      {error && (
        <span role="alert" {...stylex.props(styles.notice)}>
          {error}
        </span>
      )}
    </form>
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
  primaryButton: {
    background: '#F5A0C4',
    color: '#fff',
  },
  field: {
    border: '2px solid #EEE4F2',
    borderRadius: '14px',
    padding: '7px 12px',
    fontSize: '13px',
    fontWeight: 700,
    color: '#4A3B52',
    background: '#FCFAFE',
    outline: 'none',
    width: '190px',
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
  boardSpace: {
    flex: '1 1 auto',
  },
});
