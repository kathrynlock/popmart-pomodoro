import type { Figure } from '../src/types/index.ts';
import { FIGURE_SETS } from '../src/data/figures.ts';

export type SharedFigure = Pick<Figure, 'id' | 'name' | 'rarity' | 'img' | 'color'> & {
  set: string;
};

const figures = new Map<string, SharedFigure>(
  FIGURE_SETS.flatMap((set) =>
    set.figures.map((figure) => [figure.id, { ...figure, set: set.name }]),
  ),
);

// A share link holds the shelf itself: figure ids joined by `_`, which no id contains. Nothing is
// stored, and because unknown ids are dropped, a link can't put someone else's words on the site.
export function readShelf(ids = ''): SharedFigure[] {
  return [...new Set(ids.split('_'))].flatMap((id) => figures.get(id) ?? []);
}

export const shelfPath = (shelf: SharedFigure[]) => shelf.map(({ id }) => id).join('_');

export const friendCount = ({ length }: SharedFigure[]) =>
  `${length} ${length === 1 ? 'friend' : 'friends'}`;
