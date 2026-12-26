import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { breakpoints } from '../styles/breakpoints.stylex';
import { ModalClose } from './modalClose';
import { bringToFront } from './particles';
import { useKeyboardRoom } from './useKeyboardRoom';

interface ModalProps {
  children: ReactNode;
  label: string;
  // Runs for Escape and a click outside the card. Without it, only the card's own buttons close it.
  onClose?: () => void;
}

// A window over the page. The browser's dialog keeps the keyboard and screen readers inside it, and
// gives the focus back afterwards. The dialog itself is the dimmed backdrop, and `children` the card.
export function Modal({ children, label, onClose }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Selecting text can end outside the card, which the browser reports as a click on the backdrop.
  const pressedBackdrop = useRef(false);
  useKeyboardRoom(dialog);

  const open = () => {
    dialog.current?.showModal();
    bringToFront();
  };
  const openFirst = useEffectEvent(open);

  useLayoutEffect(() => {
    openFirst();
    const element = dialog.current;
    // Before React removes the dialog, or the browser wouldn't give the focus back.
    return () => element?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-label={label}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose?.();
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (pressedBackdrop.current && event.target === event.currentTarget) onClose?.();
      }}
      // Chrome closes a dialog on a second Escape, whatever `onCancel` says.
      onClose={(event) => {
        if (event.target !== event.currentTarget || event.currentTarget.open) return;
        if (onClose) onClose();
        else open();
      }}
      {...stylex.props(styles.backdrop)}
    >
      <ModalClose value={onClose}>{children}</ModalClose>
    </dialog>
  );
}

const styles = stylex.create({
  backdrop: {
    position: 'fixed',
    inset: 0,
    width: '100%',
    height: '100%',
    maxWidth: 'none',
    maxHeight: 'none',
    display: 'flex',
    // A window taller than the screen scrolls from its top edge.
    alignItems: { default: 'safe center', [breakpoints.mobile]: 'safe end' },
    justifyContent: 'center',
    overscrollBehavior: 'contain',
    paddingTop: 'max(20px, env(safe-area-inset-top))',
    paddingBottom: {
      default: 'max(20px, env(safe-area-inset-bottom))',
      [breakpoints.mobile]: 'var(--keyboard, 0px)',
    },
    paddingInline: { default: '20px', [breakpoints.mobile]: 0 },
    color: 'inherit',
    backgroundColor: 'rgba(74, 59, 82, 0.36)',
    backdropFilter: 'blur(3px)',
    outline: 'none',
    animation: 'ffFade 0.2s ease',
    '::backdrop': { backgroundColor: 'transparent' },
  },
});
