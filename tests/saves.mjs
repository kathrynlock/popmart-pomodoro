const starters = { 'ny-genesis': 'starter-1', 'ny-wisteria': 'starter-2' };

// The boxes a browser has saved for someone with these figures, and boxes of these colors to open.
export const boxesOf = (figures, waiting = []) => [
  ...Object.entries(figures).flatMap(([figure, count]) =>
    Array.from({ length: count }, (_, index) => ({
      id: (index === 0 && starters[figure]) || crypto.randomUUID(),
      color: 0,
      figure,
    })),
  ),
  ...waiting.map((color) => ({ id: crypto.randomUUID(), color, figure: null })),
];
