import * as stylex from '@stylexjs/stylex';
import { useLayoutEffect, useRef } from 'react';
import { useAppActions, useAppState } from '../context/AppContext';
import { formatClock } from '../services/clock';
import { breakpoints } from '../styles/breakpoints.stylex';

// The waiting boxes, and the running session or the button that starts one.
export function SessionControls({ still }: { still: boolean }) {
  const { state } = useAppState();
  const { toggleSessionPopup, toggleTimer, endSession, openBlindbox } = useAppActions();
  const timer = state.timer;
  const pendingCount = state.pending.length;

  // Starting or ending a session, or opening the last box, swaps these controls. If the focus was on
  // one, or in the window that swapped them, keep it here. React reports no blur for a removed
  // button, so `focused` stays true only then.
  const focused = useRef(false);
  const inWindow = useRef(false);
  const timerRef = useRef<HTMLDivElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  const windowOpen = state.showSessionPopup || state.showSessionComplete || state.showBlindbox;
  useLayoutEffect(() => {
    if ((focused.current || inWindow.current) && document.activeElement === document.body) {
      (timerRef.current ?? startRef.current)?.focus();
    }
    inWindow.current = windowOpen;
  }, [timer.active, windowOpen]);

  return (
    <div
      onFocus={() => (focused.current = true)}
      onBlur={() => (focused.current = false)}
      {...stylex.props(styles.actions)}
    >
      {pendingCount > 0 && (
        <button
          onClick={openBlindbox}
          aria-label={`open your blind boxes (${pendingCount})`}
          title="open your blind boxes"
          {...stylex.props(styles.gift, still && styles.still)}
        >
          <span {...stylex.props(styles.giftIcon)}>🎁</span>
          <span {...stylex.props(styles.giftCount)}>×{pendingCount}</span>
        </button>
      )}

      {timer.active ? (
        <div
          ref={timerRef}
          role="group"
          aria-label="session timer"
          tabIndex={-1}
          {...stylex.props(styles.timer)}
        >
          <div {...stylex.props(styles.timerText)}>
            <div {...stylex.props(styles.timerLabel)}>
              {timer.phase === 'break'
                ? timer.running
                  ? 'break · relax'
                  : 'break · paused'
                : timer.running
                  ? 'focusing…'
                  : 'paused'}
            </div>
            <div {...stylex.props(styles.clock)}>
              {formatClock(Math.floor(timer.total - timer.left))}{' '}
              <span {...stylex.props(styles.clockTotal)}>/ {formatClock(timer.total)}</span>
            </div>
          </div>
          <div {...stylex.props(styles.timerButtons)}>
            <button
              onClick={toggleTimer}
              aria-label={timer.running ? 'pause' : 'resume'}
              {...stylex.props(styles.timerButton, styles.playButton)}
            >
              {timer.running ? 'II' : '▶'}
            </button>
            <button
              onClick={endSession}
              aria-label="end session"
              title="end session"
              {...stylex.props(styles.timerButton, styles.endButton)}
            >
              end
            </button>
          </div>
        </div>
      ) : (
        <button ref={startRef} onClick={toggleSessionPopup} {...stylex.props(styles.startButton)}>
          start session
        </button>
      )}
    </div>
  );
}

const styles = stylex.create({
  actions: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
  },
  still: {
    animationPlayState: 'paused',
  },
  gift: {
    position: 'relative',
    cursor: 'pointer',
    border: 'none',
    width: { default: '60px', [breakpoints.mobile]: '48px' },
    height: { default: '60px', [breakpoints.mobile]: '48px' },
    borderRadius: { default: '20px', [breakpoints.mobile]: '16px' },
    background: 'linear-gradient(160deg, #FFE7C6, #FFD1A0)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: { default: '30px', [breakpoints.mobile]: '24px' },
    boxShadow: '0 8px 20px rgba(255, 197, 138, 0.45)',
    transform: 'rotate(-3deg)',
  },
  // The icon floats, not the button, so the click target stays still.
  giftIcon: {
    animation: 'ffFloat 5s ease-in-out infinite',
    animationPlayState: 'inherit',
  },
  giftCount: {
    position: 'absolute',
    top: '-6px',
    right: '-6px',
    background: '#F5A0C4',
    color: '#5B2340',
    fontSize: '12px',
    fontWeight: 900,
    borderRadius: '11px',
    minWidth: 'calc(22em / 12)',
    height: 'calc(22em / 12)',
    padding: '0 5px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0 3px 8px rgba(245, 160, 196, 0.5)',
  },
  timer: {
    display: 'flex',
    alignItems: 'center',
    gap: '14px',
    background: '#fff',
    borderRadius: '26px',
    padding: '11px 13px 11px 22px',
    boxShadow: '0 12px 30px rgba(74, 59, 82, 0.10)',
    border: '2px solid #F6EFF7',
  },
  timerText: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
  },
  timerLabel: {
    fontSize: '11px',
    fontWeight: 800,
    letterSpacing: '1.4px',
    textTransform: 'uppercase',
    color: '#765F80',
  },
  clock: {
    fontFamily: 'Nunito, sans-serif',
    fontWeight: 900,
    fontSize: '30px',
    lineHeight: 1,
    color: '#4A3B52',
    fontVariantNumeric: 'tabular-nums',
  },
  clockTotal: {
    fontSize: '18px',
    color: '#765F80',
    fontWeight: 800,
  },
  timerButtons: {
    display: 'flex',
    gap: '8px',
  },
  timerButton: {
    border: 'none',
    cursor: 'pointer',
    width: '44px',
    height: '44px',
    borderRadius: '15px',
    fontWeight: 900,
    transition: 'transform 0.12s ease',
  },
  playButton: {
    background: '#DBF0BA',
    color: '#4F6A24',
    fontSize: '17px',
    boxShadow: '0 5px 0 #C4E29A',
  },
  endButton: {
    background: '#F1E9F6',
    color: '#765F80',
    fontSize: '15px',
    width: 'auto',
    padding: '0 14px',
  },
  startButton: {
    cursor: 'pointer',
    border: 'none',
    background: '#F5A0C4',
    color: '#5B2340',
    borderRadius: '20px',
    padding: { default: '15px 26px', [breakpoints.mobile]: '11px 24px' },
    fontWeight: 900,
    fontSize: '16px',
    boxShadow: '0 8px 0 #E27FAB, 0 14px 26px rgba(245, 160, 196, 0.5)',
    transition: 'transform 0.12s ease',
  },
});
