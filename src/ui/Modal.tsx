import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useEffectEvent, useLayoutEffect, useRef } from 'react';
import { breakpoints } from '../styles/breakpoints.stylex';
import { closeWindow } from './closeWindow';
import { ModalClose } from './modalClose';
import { isPhone } from './motion';
import { bringToFront } from './particles';
import { useKeyboardRoom } from './useKeyboardRoom';

interface ModalProps {
  children: ReactNode;
  label: string;
  // Runs for Escape and a click outside the card. Without it, only the card's own buttons close it.
  onClose?: () => void;
}

// A window over the page. The browser's dialog keeps the keyboard and screen readers inside it, and
// gives the focus back afterwards. The dialog itself is the backdrop, and `children` the card.
export function Modal({ children, label, onClose }: ModalProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  // Selecting text can end outside the card, which the browser reports as a click on the backdrop.
  const pressedBackdrop = useRef(false);
  useKeyboardRoom(dialog);

  const open = () => {
    const element = dialog.current;
    if (!element) return;
    // The browser scrolls to whatever gets the focus, and the card starts below the screen. Without
    // `clip`, that scroll would undo the slide.
    element.style.overflow = 'clip';
    element.showModal();
    bringToFront();

    // A phone's keyboard would come up during the slide, so a text field waits for the end of it.
    const first = document.activeElement;
    const field =
      isPhone() && first instanceof HTMLElement && first.matches('input, textarea') ? first : null;
    if (field) element.focus({ preventScroll: true });

    const slide = element.firstElementChild?.getAnimations() ?? [];
    void Promise.allSettled(slide.map(({ finished }) => finished)).then(() => {
      element.style.overflow = '';
      if (document.activeElement === element) field?.focus();
    });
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
      tabIndex={-1}
      aria-label={label}
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        if (onClose) closeWindow(event.currentTarget, onClose);
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current = event.target === event.currentTarget;
      }}
      onClick={(event) => {
        if (onClose && pressedBackdrop.current && event.target === event.currentTarget) {
          closeWindow(event.currentTarget, onClose);
        }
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
    transition: { default: null, [breakpoints.mobile]: 'padding-bottom 0.25s ease-out' },
    color: 'inherit',
    background: 'none',
    outline: 'none',
    // Dims the page. It fades on its own, so the card doesn't have to fade with it.
    '::before': {
      content: '""',
      position: 'fixed',
      inset: 0,
      backgroundColor: 'rgba(74, 59, 82, 0.36)',
      // Too slow to redraw on a phone while the card slides.
      backdropFilter: { default: 'blur(3px)', [breakpoints.mobile]: 'none' },
      animation: 'ffFade 0.3s ease',
    },
    '::backdrop': { backgroundColor: 'transparent' },
  },
});
