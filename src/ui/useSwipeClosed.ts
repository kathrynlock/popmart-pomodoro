import { type PointerEvent, type RefObject, useRef } from 'react';
import { closeWindow } from './closeWindow';
import { DRAWER_EASING, prefersReducedMotion } from './motion';

// Marks what a finger can pull a window down by, such as its heading.
export const grab = { 'data-grab': true };

// On a phone, a window follows the finger that pulls it down, and closes after a long pull or a quick
// flick. `handle` shows only while the window can be swiped.
export function useSwipeClosed(handle: RefObject<HTMLElement | null>, onClose?: () => void) {
  const pull = useRef<{ from: number; y: number; began: number } | null>(null);

  const release = (card: HTMLElement, close: boolean) => {
    if (!pull.current) return;
    const pulled = Math.max(0, pull.current.y - pull.current.from);
    pull.current = null;
    card.style.translate = '';
    if (close && onClose) {
      closeWindow(card, onClose, pulled);
      return;
    }
    card.animate(
      { translate: [`0 ${pulled}px`, '0 0'] },
      { duration: prefersReducedMotion() ? 0 : 300, easing: DRAWER_EASING },
    );
  };

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const { target, currentTarget: card, clientY, pointerId, timeStamp } = event;
      if (!onClose || !event.isPrimary || !handle.current?.offsetHeight) return;
      if (!(target instanceof Element) || !target.closest('[data-grab]')) return;
      if (target.closest('button')) return;
      card.setPointerCapture(pointerId);
      pull.current = { from: clientY, y: clientY, began: timeStamp };
    },
    onPointerMove: ({ clientY, currentTarget }: PointerEvent<HTMLElement>) => {
      if (!pull.current) return;
      pull.current.y = clientY;
      currentTarget.style.translate = `0 ${Math.max(0, clientY - pull.current.from)}px`;
    },
    onPointerUp: ({ currentTarget, timeStamp }: PointerEvent<HTMLElement>) => {
      if (!pull.current) return;
      const { from, y, began } = pull.current;
      const pulled = y - from;
      const flicked = pulled > 60 && pulled / (timeStamp - began) > 0.4;
      release(currentTarget, pulled > Math.min(140, currentTarget.offsetHeight / 3) || flicked);
    },
    onPointerCancel: ({ currentTarget }: PointerEvent<HTMLElement>) =>
      release(currentTarget, false),
  };
}
