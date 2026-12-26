import * as stylex from '@stylexjs/stylex';
import { use, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { BarNews } from './BarNews.ts';
import { barStyles } from './barStyles.ts';

export function AccountBar({
  children,
  email,
  notice,
  offline = false,
  onDismiss,
  onRetry,
  waiting = 0,
}: {
  children?: ReactNode;
  // Missing until the account is known.
  email?: string;
  notice?: string | null;
  // The session couldn't be checked, so there's no account to sign out of or delete yet.
  offline?: boolean;
  onDismiss?: () => void;
  onRetry?: () => void;
  // Task changes the account doesn't have yet.
  waiting?: number;
}) {
  const place = use(BarNews);
  const status = waiting
    ? `☁ ${waiting} ${waiting === 1 ? 'change' : 'changes'} waiting to sync`
    : email
      ? '☁ synced'
      : offline
        ? '☁ offline'
        : '☁ syncing…';
  if (!place) return null;
  return createPortal(
    <>
      <span {...stylex.props(barStyles.about, barStyles.wideOnly)}>
        <AboutLinks />
      </span>
      {offline && (
        <>
          <span role="status" {...stylex.props(barStyles.notice)}>
            Couldn't reach the sync server. You can keep going, and your changes sync later.
          </span>
          <button onClick={onRetry} {...stylex.props(barStyles.pillButton)}>
            try again
          </button>
        </>
      )}
      {notice && (
        <span role="status" {...stylex.props(barStyles.notice)}>
          {notice}
          {onDismiss && (
            <button onClick={onDismiss} title="dismiss" {...stylex.props(styles.dismissButton)}>
              ×
            </button>
          )}
        </span>
      )}
      {children}
      {/* A phone has no room to say that all is well. */}
      <span {...stylex.props(barStyles.label, !waiting && barStyles.wideOnly)}>{status}</span>
    </>,
    place,
  );
}

export function AboutLinks() {
  return (
    <>
      <span {...stylex.props(barStyles.tagline)}>
        Focus Friends: a focus timer, task board and collectible shelf ·{' '}
      </span>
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

const styles = stylex.create({
  aboutLink: {
    color: 'inherit',
    paddingBlock: '4px',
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
});
