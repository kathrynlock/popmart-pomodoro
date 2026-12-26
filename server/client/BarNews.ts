import { createContext } from 'react';

// The place in the bar beside the account button. Each step of loading the board fills it anew, while
// the button and its window stay, so neither loses the keyboard focus.
export const BarNews = createContext<HTMLElement | null>(null);
