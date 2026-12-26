import * as stylex from '@stylexjs/stylex';
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from 'react';
import { auth } from 'void/client/react';
import { storage } from '../../src/state/storage.ts';
import { GuestBoard, LocalBoardProvider } from '../../src/board/GuestBoard.tsx';
import { createReadOnlyBoard } from '../../src/board/tasks.ts';
import { closeWindow } from '../../src/ui/closeWindow.ts';
import { Modal } from '../../src/ui/Modal.tsx';
import { ScrollingCard } from '../../src/ui/ScrollingCard.tsx';
import { breakpoints } from '../../src/styles/breakpoints.stylex.ts';
import { AccountBar } from './AccountBar.tsx';
import { BarNews } from './BarNews.ts';
import { barStyles } from './barStyles.ts';
import { CollectionSync, GuestCollection } from './CollectionSync.tsx';
import { forgetBoard } from './forgetBoard.ts';
import { onSignInReturn, signInReturn, signInWithGoogle } from './googleSignIn.ts';
import { sessionCheckFailed } from './sessionCheck.ts';
import { useOfflinePictures } from './useOfflinePictures.ts';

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
  return { attempt, Board: lazy(loadSyncedBoard), fetch: serialFetch, firstLive };
}

// Read before React renders, so the last synced tasks are in the first paint. Neither is shown again
// once a session check says this page is signed out.
const lastAccount = storage.getLastAccount();
const lastBoard = (() => {
  const saved = storage.getAccountBoard();
  return saved && { account: saved.account, ...createReadOnlyBoard(saved.tasks) };
})();

const loadSyncedBoard = () => import('./SyncedBoard.tsx');
// A browser that was signed in last time, or is back from Google, probably has an account to load. So
// don't wait for the session check.
if (lastAccount || (signInReturn && !signInReturn.failed))
  void loadSyncedBoard().catch(() => undefined);

export function AccountBoard({ children }: { children: ReactNode }) {
  useOfflinePictures();
  const [accountOpen, setAccountOpen] = useState(false);
  const [barNews, setBarNews] = useState<HTMLElement | null>(null);
  const session = auth.useSession();
  const user = session.data?.user;
  const checkFailed = sessionCheckFailed(session);
  const [signedOut, setSignedOut] = useState(false);
  if (!signedOut && !session.isPending && !user && !checkFailed) setSignedOut(true);

  const [unreachable, setUnreachable] = useState(false);
  if (!session.isPending && unreachable !== checkFailed) setUnreachable(checkFailed);

  // Without a user, the auth client is pending again on every check. After the first, what's on
  // screen stays until a check says something new.
  const checking = session.isPending && !signedOut && !unreachable;
  // A failed check isn't a sign-out: open the board saved in this browser until a check works.
  const offline = !user && !signedOut && unreachable;
  const userId = user?.id ?? (offline ? lastAccount : null);
  const onSessionLost = () => void session.refetch();

  if (checking && !lastBoard) return <BoardSpace />;
  if (!checking && !userId) {
    if (accountOpen) setAccountOpen(false);
    return (
      <>
        <GuestCollection />
        <SignInBar onSignedIn={onSessionLost} />
        <GuestBoard>{children}</GuestBoard>
      </>
    );
  }
  return (
    <BarNews value={barNews}>
      <div {...stylex.props(styles.bar, styles.accountBar)}>
        <div ref={setBarNews} {...stylex.props(styles.barNews)} />
        <AccountButton onClick={() => setAccountOpen(true)} />
      </div>
      {checking || !userId ? (
        <>
          <AccountBar />
          <LastBoard userId={lastBoard?.account}>{children}</LastBoard>
        </>
      ) : (
        <>
          <CollectionSync
            key={`collection-${userId}`}
            onSessionLost={onSessionLost}
            userId={userId}
          />
          {offline && <RetryOnFocus onRetry={onSessionLost} />}
          <SignedInBoard
            key={userId}
            email={user?.email}
            onSessionLost={onSessionLost}
            userId={userId}
          >
            {children}
          </SignedInBoard>
        </>
      )}
      {accountOpen && <AccountWindow email={user?.email} onClose={() => setAccountOpen(false)} />}
    </BarNews>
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
  const [{ attempt, Board, fetch, firstLive }, setConnection] = useState(() =>
    createBoardConnection(0),
  );
  const oldBoard = <LastBoard userId={userId}>{children}</LastBoard>;
  const loading = (
    <>
      <AccountBar email={email} />
      {oldBoard}
    </>
  );
  return (
    <BoardLoadBoundary
      email={email}
      lastBoard={oldBoard}
      onRetry={() => setConnection((last) => createBoardConnection(last.attempt + 1))}
    >
      <Suspense fallback={loading}>
        <Board
          key={attempt}
          email={email}
          fetch={fetch}
          firstLive={firstLive}
          loading={loading}
          onSessionLost={onSessionLost}
          userId={userId}
        >
          {children}
        </Board>
      </Suspense>
    </BoardLoadBoundary>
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
          <button onClick={this.retry} {...stylex.props(barStyles.pillButton)}>
            try again
          </button>
        </AccountBar>
        {this.props.lastBoard}
      </>
    );
  }
}

function AccountButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="your account"
      title="your account"
      {...stylex.props(barStyles.pillButton, styles.accountButton)}
    >
      <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
        <circle cx="8" cy="4.6" r="3.4" />
        <path d="M1.5 15a6.5 6.5 0 0 1 13 0z" />
      </svg>
      <span {...stylex.props(barStyles.wideOnly)}>account</span>
    </button>
  );
}

function AboutLinks() {
  return (
    <>
      <a href="/privacy" {...stylex.props(styles.aboutLink)}>
        privacy
      </a>{' '}
      ·{' '}
      <a href="/terms" {...stylex.props(styles.aboutLink)}>
        terms
      </a>
    </>
  );
}

function AccountWindow({ email, onClose }: { email: string | undefined; onClose: () => void }) {
  const [deleting, setDeleting] = useState(false);
  return (
    <Modal label="your account" onClose={onClose}>
      <ScrollingCard
        onClose={onClose}
        width="400px"
        heading={<h1 {...stylex.props(styles.menuTitle)}>your account</h1>}
      >
        <div {...stylex.props(styles.menuText)}>
          {email ? `signed in as ${email}` : 'waiting for the sync server…'}
        </div>
        <div {...stylex.props(styles.menuActions)}>
          {deleting ? (
            <DeleteAccount onCancel={onClose} />
          ) : (
            <>
              <button
                disabled={!email}
                onClick={() => void auth.signOut()}
                {...stylex.props(barStyles.pillButton, styles.signOut)}
              >
                sign out
              </button>
              <button
                disabled={!email}
                onClick={() => setDeleting(true)}
                {...stylex.props(styles.textButton)}
              >
                delete account
              </button>
            </>
          )}
        </div>
        <div {...stylex.props(styles.menuLinks)}>
          <AboutLinks />
        </div>
      </ScrollingCard>
    </Modal>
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
      <span role="alert" {...stylex.props(barStyles.notice)}>
        {failed
          ? "That didn't work, so your account is still here. Please try again."
          : "Delete your account, synced tasks, figures and focus history? This can't be undone."}
      </span>
      <button
        autoFocus
        disabled={busy}
        onClick={(event) => closeWindow(event.currentTarget, onCancel)}
        {...stylex.props(barStyles.pillButton)}
      >
        keep it
      </button>
      <button
        disabled={busy}
        onClick={() => void confirm()}
        {...stylex.props(barStyles.pillButton, styles.dangerButton)}
      >
        delete for good
      </button>
    </>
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
    <div role="region" aria-label="sign in" {...stylex.props(styles.bar)}>
      <span {...stylex.props(barStyles.about)}>
        {/* Google's sign-in review looks for what the app is and its policies on this page. */}
        <span {...stylex.props(barStyles.wideOnly)}>
          Focus Friends: a focus timer, task board and collectible shelf ·{' '}
        </span>
        <AboutLinks />
      </span>
      {failed && (
        <span role="alert" {...stylex.props(barStyles.notice)}>
          Google sign-in didn't finish. Please try again.
        </span>
      )}
      <span {...stylex.props(barStyles.label, barStyles.wideOnly)}>☁ sync your devices</span>
      <button
        disabled={busy}
        onClick={() => void start()}
        {...stylex.props(barStyles.pillButton, styles.googleButton)}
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
function LastBoard({ children, userId }: { children: ReactNode; userId: string | undefined }) {
  if (!lastBoard || lastBoard.account !== userId) return <BoardSpace />;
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
  // On a phone the account button is in the screen's top corner, beside the greeting. Its place is
  // measured from the app, not from this bar, so the bar takes no room unless it has news.
  accountBar: {
    position: { default: 'relative', [breakpoints.mobile]: 'static' },
    // Without a layer of its own either, or the button would be stuck under the header.
    zIndex: { default: 3, [breakpoints.mobile]: 'auto' },
  },
  barNews: {
    display: 'contents',
  },
  accountButton: {
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    position: { default: null, [breakpoints.mobile]: 'absolute' },
    zIndex: { default: null, [breakpoints.mobile]: 6 },
    top: { default: null, [breakpoints.mobile]: 'calc(12px + env(safe-area-inset-top))' },
    right: { default: null, [breakpoints.mobile]: 'calc(16px + env(safe-area-inset-right))' },
    minWidth: { default: null, [breakpoints.mobile]: '40px' },
    minHeight: { default: null, [breakpoints.mobile]: '40px' },
  },
  menuTitle: {
    fontFamily: 'Fredoka, sans-serif',
    fontWeight: 600,
    fontSize: '26px',
  },
  menuText: {
    color: '#765F80',
    fontSize: '14px',
    fontWeight: 700,
    overflowWrap: 'anywhere',
  },
  menuActions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    marginTop: '18px',
  },
  signOut: {
    background: '#F4EEF8',
    boxShadow: 'none',
    padding: '12px 20px',
  },
  aboutLink: {
    color: 'inherit',
    paddingBlock: '5px',
  },
  menuLinks: {
    marginTop: '20px',
    paddingTop: '14px',
    borderTop: '2px dashed #F0E8F4',
    color: '#765F80',
    fontSize: '13px',
    fontWeight: 700,
  },
  textButton: {
    cursor: 'pointer',
    color: '#765F80',
    padding: '8px 4px',
    fontSize: '12px',
    fontWeight: 800,
    textDecoration: 'underline',
  },
  dangerButton: {
    background: '#B8395B',
    color: '#fff',
  },
  googleButton: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    color: '#4A3B52',
  },
  lastBoard: {
    display: 'contents',
  },
  boardSpace: {
    flex: '1 1 auto',
  },
});
