import { type PointerEvent, type RefObject, useRef } from 'react';
import { prefersReducedMotion } from './motion';

// Marks what a finger can pull a window down by, such as its heading.
export const grab = { 'data-grab': true };

// On a phone, a window follows the finger that pulls it down, and closes after a long pull or a quick
// flick. `handle` shows only while the window can be swiped.
export function useSwipeClosed(handle: RefObject<HTMLElement | null>, onClose?: () => void) {
  const pull = useRef<{ from: number; y: number; at: number; speed: number } | null>(null);

  const release = (card: HTMLElement, close: boolean) => {
    if (!pull.current) return;
    const pulled = `0 ${Math.max(0, pull.current.y - pull.current.from)}px`;
    pull.current = null;
    card.style.translate = '';
    const timing = { duration: prefersReducedMotion() ? 0 : 220, easing: 'ease-out' };
    if (!close) {
      card.animate([{ translate: pulled }, { translate: '0 0' }], timing);
      return;
    }
    card
      .closest('dialog')
      ?.animate([{ opacity: 1 }, { opacity: 0 }], { ...timing, fill: 'forwards' });
    const leaving = card.animate([{ translate: pulled }, { translate: '0 100%' }], {
      ...timing,
      fill: 'forwards',
    });
    // Escape can close the window first.
    leaving.addEventListener('finish', () => card.isConnected && onClose?.());
  };

  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const { target, currentTarget: card, clientY, pointerId, timeStamp } = event;
      if (!onClose || !event.isPrimary || !handle.current?.checkVisibility()) return;
      if (!(target instanceof Element) || !target.closest('[data-grab]')) return;
      if (target.closest('button')) return;
      card.setPointerCapture(pointerId);
      pull.current = { from: clientY, y: clientY, at: timeStamp, speed: 0 };
    },
    onPointerMove: ({ clientY, currentTarget, timeStamp }: PointerEvent<HTMLElement>) => {
      if (!pull.current) return;
      const { from, y, at } = pull.current;
      const speed = (clientY - y) / Math.max(1, timeStamp - at);
      pull.current = { from, y: clientY, at: timeStamp, speed };
      currentTarget.style.translate = `0 ${Math.max(0, clientY - from)}px`;
    },
    onPointerUp: ({ currentTarget, timeStamp }: PointerEvent<HTMLElement>) => {
      if (!pull.current) return;
      const { from, y, at, speed } = pull.current;
      const pulled = y - from;
      const flicked = pulled > 20 && speed > 0.5 && timeStamp - at < 100;
      release(currentTarget, pulled > Math.min(140, currentTarget.offsetHeight / 3) || flicked);
    },
    onPointerCancel: ({ currentTarget }: PointerEvent<HTMLElement>) =>
      release(currentTarget, false),
  };
}
