#!/usr/bin/env node
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { z } from 'zod';
import { CURATED_SETS } from '../src/figures/figures.ts';
import { writeVariants } from './make-image-variants.mjs';

const SITE = 'https://www.popmart.com';
const COLLECTION = SITE + '/us/collection/nyota';
const SERIES = /^(Nyota\b.+?)\s+Series\s+(Figures|Plush Doll)$/i;
const productId = z
  .union([z.string(), z.number()])
  .transform(String)
  .pipe(z.string().regex(/^[1-9]\d*$/));
const product = z.object({ id: productId, title: z.string().trim().min(1) });
const details = z.object({
  mainSpuID: productId,
  title: z.string().trim(),
  toys: z
    .array(
      z.object({ name: z.string(), type: z.union([z.literal(1), z.literal(2)]), url: z.string() }),
    )
    .min(2),
  banners: z.array(z.object({ url: z.string() })).min(3),
});

const COMMON_COLORS = [
  '#FDE7C4',
  '#F0DCF4',
  '#DCEFD3',
  '#D3ECEF',
  '#D6E7F7',
  '#FCEFAE',
  '#FBDCB0',
  '#E4F1F8',
  '#F7DFD6',
  '#F7E4CE',
  '#E2F7D6',
  '#F7E6DD',
];
const SECRET_COLOR = '#FFE9F0';

function normalizeKey(value) {
  return value
    .normalize('NFKD')
    .replaceAll(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanFigureName(name) {
  return name
    .replace(/\s*[（(]\s*secret(?:\s+edition)?\s*[）)]\s*$/i, '')
    .replaceAll(/\s+/g, ' ')
    .trim();
}

async function get(url, request) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await request(url, {
        headers: { 'Accept-Language': 'en-US,en;q=0.9' },
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      });
      if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
      return response;
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
}

async function page(url, request) {
  const html = await (await get(url, request)).text();
  const data = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(html);
  if (!data) throw new Error(`Missing Pop Mart page data at ${url}`);
  return { html, props: JSON.parse(data[1]).props.pageProps };
}

async function download(url, base, request, images) {
  const source = new URL(url);
  if (source.protocol !== 'https:' || !source.hostname.endsWith('.popmart.com')) {
    throw new Error(`Unexpected Pop Mart image URL: ${url}`);
  }
  const response = await get(url, request);
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(mime)) {
    throw new Error(`Unexpected image type at ${url}`);
  }
  const buffer = Buffer.from(await response.arrayBuffer());
  const image = sharp(buffer, { limitInputPixels: 16_000_000 });
  const { format } = await image.metadata();
  const type = format === 'heif' ? 'avif' : format;
  if (mime !== `image/${type}`) throw new Error(`Mismatched image type at ${url}`);
  // Reading metadata alone accepts truncated images.
  await image.raw().toBuffer();
  const filename = `${base}.${type === 'jpeg' ? 'jpg' : type}`;
  images.set(filename, buffer);
  return filename;
}

async function buildSet({ id, title }, name, html, request, images) {
  const href = new RegExp(`href="(/us/products/${id}/[^"]+)"`).exec(html)?.[1];
  if (!href) throw new Error(`Missing product link for ${id}`);
  const { props } = await page(SITE + href.replaceAll('&amp;', '&'), request);
  const info = details.parse(props.serverSeoData?.commonInfo);
  if (info.mainSpuID !== id || info.title !== title || !info.toys.some((toy) => toy.type === 1)) {
    throw new Error(`Unexpected product details for ${id}`);
  }

  const setId = `popmart-${id}`;
  const figures = [];
  for (const [index, toy] of info.toys.entries()) {
    const name = cleanFigureName(toy.name);
    const slug = normalizeKey(name).replaceAll(' ', '-');
    const figureId = `${setId}-${slug}`;
    if (!slug || figureId.length > 64 || figures.some((f) => f.id === figureId)) {
      throw new Error(`Invalid or duplicate figure ID: ${figureId}`);
    }
    const secret = toy.type === 2;
    figures.push({
      id: figureId,
      name,
      rarity: secret ? 'secret' : 'common',
      color: secret ? SECRET_COLOR : COMMON_COLORS[index % COMMON_COLORS.length],
      img: await download(toy.url, `/figures/${setId}/${slug}`, request, images),
      weight: secret ? 1 : 12,
    });
  }
  return {
    id: setId,
    name,
    series: title.includes('×')
      ? 'Collab figures'
      : /Plush Doll$/i.test(title)
        ? 'Plush'
        : 'Figures',
    active: true,
    box: await download(info.banners[2].url, `/boxes/${setId}`, request, images),
    figures,
  };
}

export async function syncCatalog({ root, request = fetch, dryRun = false }) {
  const file = path.join(root, 'src/figures/popmartSets.generated.json');
  const existing = JSON.parse(await readFile(file, 'utf8'));
  const known = new Set([
    ...CURATED_SETS.map((s) => 'popmart-' + s.productId),
    ...existing.map((s) => s.id),
  ]);
  const names = new Set([...CURATED_SETS, ...existing].map((s) => normalizeKey(s.name)));
  const { html, props } = await page(COLLECTION, request);
  const products = z
    .array(product)
    .parse(props.serverCollectionRaw?.productData)
    .filter((p) => SERIES.test(p.title));
  if (!products.length) throw new Error('No Nyota series found on the Pop Mart collection page');

  const added = [];
  const images = new Map();
  for (const item of products) {
    const id = 'popmart-' + item.id;
    if (known.has(id)) continue;
    const name = item.title.replace(SERIES, '$1').replace(/^Nyota\s+(?!×)/i, 'Nyota — ');
    const key = normalizeKey(name);
    if (names.has(key)) continue;
    added.push(await buildSet(item, name, html, request, images));
    known.add(id);
    names.add(key);
  }

  if (!dryRun && added.length) {
    for (const [filename, buffer] of images) {
      const dest = path.join(root, 'public', filename);
      await mkdir(path.dirname(dest), { recursive: true });
      await writeFile(dest, buffer);
      await writeVariants(dest);
    }
    // Only publish the new catalog once all the artwork exists.
    await writeFile(file + '.tmp', JSON.stringify([...existing, ...added], null, 2) + '\n');
    await rename(file + '.tmp', file);
  }
  return added;
}

export function preview(sets, base) {
  const label = (value) => value.replaceAll(/[^\p{L}\p{N} ×—'-]/gu, '');
  const thumbnail = (img) => `<img src="${base}${img}" width="100" alt="${path.basename(img)}">`;
  return sets
    .map((set) =>
      [
        `### [${label(set.name)}](${SITE}/us/products/${set.id.slice('popmart-'.length)})`,
        '',
        '| Artwork | Name | Rarity |',
        '| --- | --- | --- |',
        `| ${thumbnail(set.box)} | Box | |`,
        ...set.figures.map((f) => `| ${thumbnail(f.img)} | ${label(f.name)} | ${f.rarity} |`),
      ].join('\n'),
    )
    .join('\n\n');
}

if (import.meta.main) {
  const dryRun = process.argv.includes('--dry-run');
  const added = await syncCatalog({ root: path.resolve(import.meta.dirname, '..'), dryRun });
  console.log(
    `${dryRun ? 'Dry run: ' : ''}${added.length} new set(s)`,
    added.map((s) => s.name),
  );
  if (!dryRun && added.length && process.env.CATALOG_PR_BODY) {
    const base = `https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY}/refs/heads/${process.env.CATALOG_BRANCH}/public`;
    await writeFile(process.env.CATALOG_PR_BODY, preview(added, base));
  }
}
