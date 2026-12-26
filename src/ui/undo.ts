import { createStore, useStore } from '../state/createStore';

// The last thing that can be taken back. A store of its own, so offering an undo from the board
// doesn't render the board again.
type Undo = {
  message: string;
  undo: () => void;
  landing: string; // selector for what comes back, which gets the keyboard focus
};

const offer = createStore<Undo | null>(null);
export const offerUndo = offer.set;
export const useUndoOffer = () => useStore(offer);
