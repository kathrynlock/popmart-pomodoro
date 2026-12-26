import { readdirSync } from 'node:fs';
import { expect, test } from 'vite-plus/test';
import { FIGURE_SETS } from '../src/figures/figures.ts';
import { largeImg, smallImg } from '../src/figures/imageSrc.ts';

// Knip follows imports, so it can't see a picture that nothing draws.
test('public/ holds exactly the pictures the catalog draws', () => {
  const local = FIGURE_SETS.flatMap(({ box, figures }) => [
    box,
    ...figures.map(({ img }) => img),
  ]).flatMap((src) => (src?.startsWith('/') ? [src, smallImg(src), largeImg(src)] : []));
  const shipped = ['figures', 'boxes'].flatMap((folder) =>
    readdirSync(`public/${folder}`, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/^public/, '')),
  );
  expect(new Set(shipped)).toEqual(new Set(local));
});
