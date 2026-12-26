import { expect, test } from 'vite-plus/test';
import {
  boxesFromCounts,
  countBoxes,
  mergeAccountBoxes,
  mergeBoxes,
  openNextBox,
  starterCollection,
} from '../src/figures/collection';
import type { OwnedBox } from '../src/state/types';

const box = (id: string, figure: string | null = null, color = 0): OwnedBox => ({
  id,
  color,
  figure,
});
const none = new Set<string>();

test('boxes count as figures once opened, and as waiting until then', () => {
  const boxes = [box('a', 'cat'), box('b', null, 3), box('c', 'cat'), box('d', 'dog')];
  expect(countBoxes(boxes)).toEqual({ boxes, collection: { cat: 2, dog: 1 }, pending: [3] });
});

test('opening uses the first waiting box, and says when there is none', () => {
  expect(openNextBox([box('a', 'cat'), box('b'), box('c')], 'dog')).toEqual([
    box('a', 'cat'),
    box('b', 'dog'),
    box('c'),
  ]);
  expect(openNextBox([box('a', 'cat')], 'dog')).toBeNull();
});

test('merging keeps every box once, opened if either side opened it', () => {
  const first = [box('a', 'cat'), box('b')];
  const second = [box('a', 'dog'), box('b', 'fox'), box('c')];
  expect(mergeBoxes(first, second)).toEqual([box('a', 'cat'), box('b', 'fox'), box('c')]);
});

test('a figure from a box two devices opened moves to a box that is still waiting', () => {
  const account = [box('a', 'cat'), box('b')];
  const local = [box('a', 'dog'), box('b')];
  expect(mergeAccountBoxes(account, local, none)).toEqual({
    boxes: [box('a', 'cat'), box('b', 'dog')],
    lost: [],
  });
});

test('that figure is lost when no box is waiting', () => {
  expect(mergeAccountBoxes([box('a', 'cat')], [box('a', 'dog')], none)).toEqual({
    boxes: [box('a', 'cat')],
    lost: ['dog'],
  });
});

test('a figure another tab already moved is not moved again', () => {
  const account = [box('a', 'cat'), box('b', 'dog'), box('c')];
  const local = [box('a', 'dog'), box('b'), box('c')];
  expect(mergeAccountBoxes(account, local, none)).toEqual({ boxes: account, lost: [] });
});

test('a box opened before signing in takes the account’s figure', () => {
  const account = [box('starter-3', 'cat'), box('b')];
  const local = [box('starter-3', 'dog')];
  expect(mergeAccountBoxes(account, local, new Set(['starter-3']))).toEqual({
    boxes: account,
    lost: [],
  });
});

// Every way two devices can hold the same three boxes: waiting, opened by one, or opened by both.
test('no merge drops a figure, invents a box or changes when repeated', () => {
  const choices: [string | null, string | null][] = [
    [null, null],
    ['cat', null],
    [null, 'dog'],
    ['cat', 'dog'],
    ['cat', 'cat'],
  ];
  for (const a of choices) {
    for (const b of choices) {
      for (const c of choices) {
        const sides = [a, b, c];
        const account = sides.map(([figure], i) => box(`${i}`, figure && `${figure}-${i}`));
        const local = sides.map(([mine, figure], i) =>
          box(`${i}`, figure && `${mine === figure ? mine : figure}-${i}`),
        );
        const { boxes, lost } = mergeAccountBoxes(account, local, none);
        const figures = new Set([...account, ...local].flatMap(({ figure }) => figure ?? []));
        const kept = [...boxes.flatMap(({ figure }) => figure ?? []), ...lost];
        expect(kept.toSorted()).toEqual([...figures].toSorted());
        expect(boxes.map(({ id }) => id)).toEqual(['0', '1', '2']);
        expect(mergeAccountBoxes(boxes, boxes, none)).toEqual({ boxes, lost: [] });
      }
    }
  }
});

test('an old save with only counts keeps every figure and waiting box', () => {
  const boxes = boxesFromCounts({ 'ny-genesis': 2, cat: 1 }, [4, 5]);
  expect(countBoxes(boxes)).toMatchObject({
    collection: { 'ny-genesis': 2, cat: 1 },
    pending: [4, 5],
  });
  expect(new Set(boxes.map(({ id }) => id)).size).toBe(5);
  // One of the two is the starter figure every browser has, so signing in doesn't add it again.
  expect(boxes.filter(({ id }) => id === 'starter-1')).toHaveLength(1);
  expect(boxes.some(({ id }) => id === 'starter-3')).toBe(false);
});

test('an untouched old save becomes exactly the starter boxes', () => {
  const { boxes } = starterCollection;
  const { collection, pending } = countBoxes(boxes);
  expect(boxesFromCounts(collection, pending)).toEqual(boxes);
});
