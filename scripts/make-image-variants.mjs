// Writes the WebP copies the app draws next to each figure and box image in public/ (see
// src/figures/imageSrc.ts). sync-popmart.mjs calls writeVariants for new art, and `vp run images`
// rewrites them all. sharp is pinned exactly in package.json, which fixes the libvips and libwebp
// versions, so the same source always gives the same bytes.
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const SOURCE = /\.(png|jpe?g|webp|avif)$/;
const SIZES = { '.sm.webp': 360, '.lg.webp': 1200 };

export async function writeVariants(file) {
  for (const [suffix, size] of Object.entries(SIZES)) {
    await sharp(file)
      .resize(size, size, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82, effort: 5 })
      .toFile(file.replace(SOURCE, suffix));
  }
}

if (import.meta.main) {
  const pub = path.resolve(import.meta.dirname, '../public');
  const sources = [];
  for (const dir of ['figures', 'boxes']) {
    for (const file of await readdir(path.join(pub, dir), { recursive: true })) {
      if (SOURCE.test(file) && !/\.(sm|lg)\.webp$/.test(file))
        sources.push(path.join(pub, dir, file));
    }
  }
  for (const file of sources) await writeVariants(file);
  console.log(`Wrote WebP copies of ${sources.length} images`);
}
