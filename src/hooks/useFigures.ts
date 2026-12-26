import type { Figure, FigureSet } from '../types';
import { FIGURE_SETS } from '../data/figures';

export function useFigures() {
  const findFigure = (id: string): { fig: Figure; set: FigureSet } | null => {
    for (const set of FIGURE_SETS) {
      const fig = set.figures.find((f) => f.id === id);
      if (fig) return { fig, set };
    }
    return null;
  };

  const activeSets = FIGURE_SETS.filter((s) => s.active);

  const pickRandomFigure = (setId?: string): Figure => {
    const activeSet = activeSets.find((s) => s.id === setId) || activeSets[0] || FIGURE_SETS[0];
    const first = activeSet?.figures[0];
    if (!first) throw new Error('There are no figures to pick from.');
    const total = activeSet.figures.reduce((a, f) => a + f.weight, 0);
    let r = Math.random() * total;
    for (const f of activeSet.figures) {
      if ((r -= f.weight) <= 0) return f;
    }
    return first;
  };

  return { findFigure, pickRandomFigure, allSets: FIGURE_SETS, activeSets };
}
