import { useSyncExternalStore } from 'react';

// The last thing that can be taken back. A store of its own, so offering an undo from the board
// doesn't render the board again.
type Undo = {
  message: string;
  undo: () => void;
  landing: string; // selector for what comes back, which gets the keyboard focus
};

let offer: Undo | null = null;
const listeners = new Set<() => void>();

export function offerUndo(next: Undo | null) {
  offer = next;
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const useUndoOffer = () => useSyncExternalStore(subscribe, () => offer);
