import { useLayoutEffect, useRef } from 'react';
import type { Task, TaskStatus } from '../types';
import { prefersReducedMotion } from '../services/motion';

type PendingMove = {
  id: number;
  status: TaskStatus;
  before: Map<number, DOMRect>;
};

function cards(board: HTMLElement) {
  return new Map(
    Array.from(
      board.querySelectorAll<HTMLElement>('[data-task-id]'),
      (card) => [Number(card.dataset.taskId), card] as const,
    ),
  );
}

const timing = { duration: 340, easing: 'cubic-bezier(0.32, 0, 0.16, 1)' };

function flyCard(card: HTMLElement, from: DOMRect, to: DOMRect) {
  // The lists clip their contents, so travel above them while the real card holds its slot.
  const copy = document.importNode(card, true);
  copy.inert = true;
  Object.assign(copy.style, {
    position: 'fixed',
    left: `${to.left}px`,
    top: `${to.top}px`,
    width: `${to.width}px`,
    pointerEvents: 'none',
    zIndex: 6,
  });
  document.body.append(copy);
  // Not `visibility`, which would take the keyboard focus away.
  card.style.opacity = '0';

  const dx = from.left - to.left;
  const dy = from.top - to.top;
  const flight = copy.animate(
    [
      { transform: `translate(${dx}px, ${dy}px)` },
      {
        transform: `translate(${dx / 2}px, ${dy / 2 - 10}px) scale(1.025)`,
        boxShadow: '0 14px 26px rgba(74, 59, 82, 0.16)',
      },
      { transform: 'none' },
    ],
    timing,
  );
  const restore = () => {
    copy.remove();
    card.style.opacity = '';
  };
  flight.onfinish = restore;
  flight.oncancel = restore;
  return flight;
}

export function useTaskMove(
  tasks: readonly Task[],
  moveTask: (id: number, status: TaskStatus) => void,
) {
  const boardRef = useRef<HTMLElement>(null);
  const pending = useRef<PendingMove | null>(null);
  const active = useRef<Animation[]>([]);

  function cancelMove() {
    active.current.forEach((animation) => animation.cancel());
    active.current = [];
  }

  // Saving an optimistic move can refresh tasks while the card is still in flight.
  useLayoutEffect(() => cancelMove, []);

  function moveByButton(id: number, status: TaskStatus) {
    const before = new Map<number, DOMRect>();
    if (boardRef.current && !prefersReducedMotion()) {
      cards(boardRef.current).forEach((card, key) => before.set(key, card.getBoundingClientRect()));
    }
    cancelMove();
    pending.current = { id, status, before };
    moveTask(id, status);
  }

  useLayoutEffect(() => {
    const move = pending.current;
    if (!move || !boardRef.current) return;
    pending.current = null;
    if (!tasks.some((task) => task.id === move.id && task.status === move.status)) return;

    const current = cards(boardRef.current);
    const card = current.get(move.id);
    if (!card) return;
    card.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    // The button that was pressed went with the old card.
    card.focus({ preventScroll: true });
    const from = move.before.get(move.id);
    if (!from) return;

    const to = card.getBoundingClientRect();
    // On stacked boards the whole column moves when the board scrolls.
    // Read every position before starting an animation: reading after one lays the board out again.
    const shifts: [HTMLElement, number][] = [];
    if (from.left !== to.left) {
      current.forEach((other, id) => {
        const before = move.before.get(id);
        if (!before || id === move.id) return;
        const dy = before.top - other.getBoundingClientRect().top;
        if (dy) shifts.push([other, dy]);
      });
    }

    const flight = flyCard(card, from, to);
    active.current = [flight];
    flight.addEventListener('finish', () => {
      if (active.current[0] === flight) active.current = [];
    });
    for (const [other, dy] of shifts) {
      active.current.push(
        other.animate([{ translate: `0 ${dy}px` }, { translate: 'none' }], timing),
      );
    }
  }, [tasks]);

  return { boardRef, moveByButton };
}
