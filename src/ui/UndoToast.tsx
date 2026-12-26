import * as stylex from '@stylexjs/stylex';
import { breakpoints } from '../styles/breakpoints.stylex';
import { useEffect, useEffectEvent, useState } from 'react';
import { offerUndo, useUndoOffer } from './undo';

const SHOWN_FOR = 8_000;

// What comes back can take a moment to appear. Gives up if the focus has moved somewhere else.
function focusOnceShown(selector: string) {
  const from = document.activeElement;
  const deadline = Date.now() + 1_000;
  const look = () => {
    const now = document.activeElement;
    if (now !== from && now !== document.body) return;
    const element = document.querySelector<HTMLElement>(selector);
    if (element) element.focus();
    else if (Date.now() < deadline) requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

export function UndoToast() {
  const offer = useUndoOffer();
  // Someone is pointing at it or has the keyboard on it, so it waits for them.
  const [held, setHeld] = useState(false);

  useEffect(() => {
    if (!offer || held) return;
    const timeout = setTimeout(() => offerUndo(null), SHOWN_FOR);
    return () => clearTimeout(timeout);
  }, [offer, held]);

  const undo = () => {
    if (!offer) return;
    offer.undo();
    offerUndo(null);
    setHeld(false);
    focusOnceShown(offer.landing);
  };

  // The button is many Tab presses away from the board, so the usual shortcut works too.
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key.toLowerCase() !== 'z' || event.shiftKey || !(event.metaKey || event.ctrlKey)) {
      return;
    }
    // A text field has its own undo, and an open window covers this one.
    if (document.querySelector('dialog[open]')) return;
    if (event.target instanceof Element && event.target.matches('input, textarea')) return;
    event.preventDefault();
    undo();
  });
  useEffect(() => {
    if (!offer) return;
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [offer]);

  return (
    <div role="status" {...stylex.props(styles.place)}>
      {offer && (
        <div
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          {...stylex.props(styles.toast)}
        >
          <span {...stylex.props(styles.message)}>{offer.message}</span>
          <button onClick={undo} {...stylex.props(styles.undo)}>
            undo
          </button>
        </div>
      )}
    </div>
  );
}

const styles = stylex.create({
  // Takes no room, so the board doesn't move. The message sits just above the shelf.
  place: {
    position: 'relative',
    zIndex: 7,
    height: 0,
    flexShrink: 0,
  },
  toast: {
    position: 'absolute',
    bottom: '14px',
    left: '16px',
    right: '16px',
    boxSizing: 'border-box',
    width: 'fit-content',
    maxWidth: '420px',
    marginInline: 'auto',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    padding: '6px 6px 6px 18px',
    borderRadius: '18px',
    background: '#4A3B52',
    color: '#fff',
    fontSize: '14px',
    fontWeight: 800,
    boxShadow: '0 12px 30px rgba(74, 59, 82, 0.28)',
    animation: 'ffFade 0.2s ease',
  },
  message: {
    minWidth: 0,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  undo: {
    flex: 'none',
    border: 'none',
    cursor: 'pointer',
    borderRadius: '13px',
    padding: '9px 14px',
    background: {
      default: 'transparent',
      ':hover': { default: null, [breakpoints.mouse]: 'rgba(255, 255, 255, 0.14)' },
    },
    color: '#FFD1E4',
    fontSize: '14px',
    fontWeight: 900,
    textDecoration: 'underline',
  },
});
