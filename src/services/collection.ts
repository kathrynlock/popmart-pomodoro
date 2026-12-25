import type { AppState, FocusSession, OwnedBox } from '../types';

export type Collection = { boxes: OwnedBox[]; displayed: string[]; sessions: FocusSession[] };

// Everyone starts with these. The ids are the same in every browser, so signing in on a second
// device doesn't add them again.
const starterFigures: OwnedBox[] = [
  { id: 'starter-1', color: 0, figure: 'ny-genesis' },
  { id: 'starter-2', color: 0, figure: 'ny-wisteria' },
];
export const starterCollection: Collection = {
  boxes: [...starterFigures, { id: 'starter-3', color: 2, figure: null }],
  displayed: ['ny-genesis', 'ny-wisteria'],
  sessions: [],
};

// The counts the rest of the app reads, worked out from the boxes.
export function countBoxes(boxes: OwnedBox[]): Pick<AppState, 'boxes' | 'collection' | 'pending'> {
  const collection: AppState['collection'] = {};
  const pending: number[] = [];
  for (const { color, figure } of boxes) {
    if (figure === null) pending.push(color);
    else collection[figure] = (collection[figure] ?? 0) + 1;
  }
  return { boxes, collection, pending };
}

export function openNextBox(boxes: OwnedBox[], figure: string): OwnedBox[] | null {
  const next = boxes.findIndex((box) => box.figure === null);
  return next < 0 ? null : boxes.map((box, index) => (index === next ? { ...box, figure } : box));
}

// Every box from both lists, once each. If a box was opened on two devices, `first` decides
// which figure was in it.
export function mergeBoxes(first: OwnedBox[], second: OwnedBox[]): OwnedBox[] {
  const boxes = new Map(first.map((box) => [box.id, box]));
  for (const box of second) {
    const known = boxes.get(box.id);
    if (!known || known.figure === null) boxes.set(box.id, box);
  }
  return [...boxes.values()];
}

// The account's boxes with this device's added. The account says which figure is in a box two
// devices opened. This device's figure then goes into a box that's still waiting, and is `lost` if
// there is none. Boxes in `ignore` just take the account's figure.
//
// Another tab may have moved the figure already. Then the account has it in a box this list still
// shows as waiting, so it isn't moved twice.
export function mergeAccountBoxes(
  account: OwnedBox[],
  local: OwnedBox[],
  ignore: ReadonlySet<string>,
): { boxes: OwnedBox[]; lost: string[] } {
  const accountFigures = new Map(account.map(({ figure, id }) => [id, figure]));
  const localFigures = new Map(local.map(({ figure, id }) => [id, figure]));
  const openedElsewhere = account.flatMap(({ figure, id }) =>
    figure && !localFigures.get(id) ? [figure] : [],
  );
  const homeless = local.flatMap(({ figure, id }) => {
    const kept = accountFigures.get(id);
    if (!figure || !kept || kept === figure || ignore.has(id)) return [];
    const moved = openedElsewhere.indexOf(figure);
    if (moved < 0) return [figure];
    openedElsewhere.splice(moved, 1);
    return [];
  });
  const boxes = mergeBoxes(account, local).map((box) =>
    box.figure === null && homeless.length ? { ...box, figure: homeless.shift()! } : box,
  );
  return { boxes, lost: homeless };
}

// Saves from before boxes had ids hold only counts.
export function boxesFromCounts(collection: AppState['collection'], pending: number[]): OwnedBox[] {
  const figures = Object.entries(collection).flatMap(([figure, count]) =>
    Array<string>(count).fill(figure),
  );
  const starters = starterFigures.filter(({ figure }) => {
    const index = figures.indexOf(figure!);
    if (index >= 0) figures.splice(index, 1);
    return index >= 0;
  });
  // With nothing opened yet, the first waiting box is still the starter box.
  const starterBox = !figures.length && pending.length > 0;
  return [
    ...starters,
    ...figures.map((figure) => ({ id: crypto.randomUUID(), color: 0, figure })),
    ...pending.map((color, index) => ({
      id: starterBox && index === 0 ? 'starter-3' : crypto.randomUUID(),
      color,
      figure: null,
    })),
  ];
}
