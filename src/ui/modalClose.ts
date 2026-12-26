import { createContext } from 'react';

// How the window around a card closes. Nothing, while it can't be.
export const ModalClose = createContext<(() => void) | undefined>(undefined);
