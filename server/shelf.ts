import { FIGURE_SETS } from '../src/figures/figures.ts';

const figures = new Map(
  FIGURE_SETS.flatMap((set) =>
    set.figures.map((figure) => [figure.id, { ...figure, set: set.name }] as const),
  ),
);

// Old links only list the shelf. A tilde introduces the optional rest of the collection.
export function readShelf(ids = '') {
  const [displayed = '', extra = ''] = ids.split('~');
  const seen = new Set<string>();
  function read(part: string) {
    return part.split('_').flatMap((id) => {
      const figure = figures.get(id);
      if (!figure || seen.has(id)) return [];
      seen.add(id);
      return [figure];
    });
  }
  const shelf = read(displayed);
  const collection = read(extra);
  const path =
    shelf.map((f) => f.id).join('_') +
    (collection.length ? '~' + collection.map((f) => f.id).join('_') : '');
  const all = [...shelf, ...collection];
  const subject = collection.length ? 'collection' : 'shelf';
  const title = `a ${subject} of ${all.length} ${all.length === 1 ? 'friend' : 'friends'}`;
  const shown = all.slice(0, 5);
  return { shelf, collection, path, title, shown, more: all.length - shown.length };
}

export type SharedShelf = ReturnType<typeof readShelf>;
