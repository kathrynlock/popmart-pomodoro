import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { onTestFinished, test } from 'vite-plus/test';
import { preview, syncCatalog } from '../scripts/sync-popmart.mjs';
import { FIGURE_SETS } from '../src/figures/figures.ts';
import { largeImg, smallImg } from '../src/figures/imageSrc.ts';

const catalog = 'src/figures/importedSets.generated.json';
const image = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'pink' } })
  .jpeg()
  .toBuffer();
// A blue box on the plain background Pop Mart uses.
const boxPhoto = await sharp({
  create: { width: 40, height: 40, channels: 3, background: '#f5f5f5' },
})
  .composite([{ input: { create: { width: 16, height: 24, channels: 3, background: 'blue' } } }])
  .png()
  .toBuffer();
// Half pink and half blue, like a photo of a scene.
const scene = await sharp({ create: { width: 40, height: 40, channels: 3, background: 'pink' } })
  .composite([
    {
      input: { create: { width: 20, height: 40, channels: 3, background: 'blue' } },
      left: 0,
      top: 0,
    },
  ])
  .jpeg()
  .toBuffer();
const cdn = 'https://prod-global-biz.popmart.com';
const series = { id: '12345', title: 'Nyota Day Out Series Figures' };
const details = {
  mainSpuID: series.id,
  title: series.title,
  toys: [
    { name: 'Hello', type: 1, url: `${cdn}/hello` },
    { name: 'Bye（Secret）', type: 2, url: `${cdn}/bye` },
  ],
  banners: ['hero', 'family', 'box', 'display'].map((name) => ({ url: `${cdn}/${name}` })),
};

async function fixture() {
  const root = await mkdtemp(path.join(tmpdir(), 'nyota-'));
  onTestFinished(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, catalog);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, '[]\n');
  return { root, file };
}

function page(pageProps) {
  return new Response(
    `<a href="/us/products/12345/day-out"></a><script id="__NEXT_DATA__">${JSON.stringify({ props: { pageProps } })}</script>`,
  );
}

function store({ products = [series], info = details, box = boxPhoto, type = 'image/png' } = {}) {
  return (url) => {
    if (url.endsWith('/collection/nyota'))
      return page({ serverCollectionRaw: { productData: products } });
    if (url.endsWith('/day-out')) return page({ serverSeoData: { commonInfo: info } });
    if (url === cdn + '/box') return new Response(box, { headers: { 'content-type': type } });
    const isScene = url === cdn + '/hero' || url === cdn + '/family';
    return new Response(isScene ? scene : image, { headers: { 'content-type': 'image/jpeg' } });
  };
}

test('a dry run previews only new sets and a repeat import never touches saved figures', async () => {
  const { root, file } = await fixture();
  const request = store({ products: [series, series] });
  const proposed = await syncCatalog({ root, request, dryRun: true });
  assert.equal(await readFile(file, 'utf8'), '[]\n');
  assert.deepEqual(await readdir(root), ['src']);
  const added = await syncCatalog({ root, request });
  assert.deepEqual(added, proposed);
  assert.equal(added.length, 1);
  const [set] = added;
  assert.equal(set.name, 'Nyota — Day Out');
  assert.deepEqual(
    set.figures.map((f) => [f.id, f.rarity]),
    [
      ['popmart-12345-hello', 'common'],
      ['popmart-12345-bye', 'secret'],
    ],
  );
  const body = preview(added, 'https://example.org/public');
  assert.ok(body.includes('[Nyota — Day Out](https://www.popmart.com/us/products/12345)'));
  assert.ok(body.includes('| Bye | secret |'));
  // Only the box is left of its picture.
  const { width, height } = await sharp(path.join(root, 'public', set.box)).metadata();
  assert.deepEqual([width, height], [16, 24]);
  for (const { img } of set.figures) {
    assert.deepEqual(await readFile(path.join(root, 'public', img)), image);
  }
  for (const img of [set.box, ...set.figures.map((f) => f.img)]) {
    assert.ok(body.includes('https://example.org/public' + img));
    for (const copy of [smallImg(img), largeImg(img)]) {
      assert.equal((await sharp(path.join(root, 'public', copy)).metadata()).format, 'webp');
    }
  }
  const urls = [];
  const renamed = store({
    products: [
      { ...series, title: 'Nyota Renamed Series Figures' },
      { ...series, id: '3080', title: 'Nyota Old Series Figures' },
      { ...series, id: '88', title: 'Nyota I Am the Seasons Series Figures' },
    ],
  });
  const again = await syncCatalog({
    root,
    request: (url) => {
      urls.push(url);
      return renamed(url);
    },
  });
  assert.deepEqual(again, []);
  assert.deepEqual(urls, ['https://www.popmart.com/us/collection/nyota']);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), added);
  assert.deepEqual(await readFile(path.join(root, 'public', set.figures[0].img)), image);
});

test('a plush pendant set is told apart from its series, and single items are left out', async () => {
  const { root } = await fixture();
  const title = 'Nyota Day Out Series - Soft-Face Plush Pendant';
  const added = await syncCatalog({
    root,
    request: store({
      products: [
        { id: '1', title: 'Nyota Day Out Series - Soft-Face Plush Doll - Hello' },
        { id: '2', title: 'Nyota Day Out Series - Long Lanyard' },
        { id: '3', title: 'Nyota Day Out Plush Doll Pendant' },
        { ...series, title },
      ],
      info: { ...details, title },
    }),
  });
  assert.deepEqual(
    added.map(({ name, series: kind }) => [name, kind]),
    [['Nyota — Day Out Plush Pendants', 'Plush']],
  );
});

test('a new release preserves an unlisted set and its artwork', async () => {
  const { root, file } = await fixture();
  const old = {
    id: 'popmart-70',
    name: 'Nyota — Old Set',
    figures: [{ id: 'popmart-70-one', img: '/figures/popmart-70/one.jpg' }],
  };
  const dir = path.join(root, 'public/figures/popmart-70');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'one.jpg'), image);
  await writeFile(file, JSON.stringify([old]));
  const added = await syncCatalog({ root, request: store() });
  assert.equal(added.length, 1);
  assert.deepEqual(JSON.parse(await readFile(file, 'utf8')), [old, ...added]);
  assert.deepEqual(await readFile(path.join(dir, 'one.jpg')), image);
});

const invalidInputs = {
  'HTML instead of box art': { box: '<html>', type: 'text/html' },
  'invalid JPEG bytes': { box: '<html>', type: 'image/jpeg' },
  'truncated image': { box: image.subarray(0, Math.floor(image.length / 2)), type: 'image/jpeg' },
  'wrong product': { info: { ...details, mainSpuID: '42' } },
  'partial set': { info: { ...details, toys: details.toys.slice(0, 1) } },
  'duplicate figure slug': {
    info: { ...details, toys: [...details.toys, { ...details.toys[0], name: 'Hello!' }] },
  },
  'overlong figure ID': {
    info: { ...details, toys: [...details.toys, { ...details.toys[0], name: 'x'.repeat(60) }] },
  },
  'external image URL': {
    info: {
      ...details,
      toys: [...details.toys, { name: 'Extra', type: 1, url: 'https://example.org/photo' }],
    },
  },
  'missing products': { products: [] },
  'no picture of the box': {
    box: scene,
    type: 'image/jpeg',
    info: { ...details, banners: details.banners.slice(0, 3) },
  },
};

for (const [reason, change] of Object.entries(invalidInputs)) {
  test(`${reason} leaves catalog and artwork untouched`, async () => {
    const { root, file } = await fixture();
    await assert.rejects(syncCatalog({ root, request: store(change) }));
    assert.deepEqual(await readdir(root), ['src']);
    assert.equal(await readFile(file, 'utf8'), '[]\n');
  });
}

test('the bundled catalog uses unique, shareable figure IDs and real local artwork', async () => {
  const ids = new Set();
  for (const set of FIGURE_SETS) {
    assert.ok(set.figures.length);
    for (const fig of set.figures) {
      assert.match(fig.id, /^[a-zA-Z0-9-]{1,64}$/);
      assert.ok(!ids.has(fig.id), fig.id);
      ids.add(fig.id);
    }
    for (const img of [set.box, ...set.figures.map((f) => f.img)]) {
      if (img.startsWith('https://') && set.productId) continue;
      await sharp(path.join('public', img)).raw().toBuffer();
    }
  }
});

// `vp run images` makes these, and a catalog sync makes them for new art.
test('every figure and box image is hosted here, with its WebP copies at the drawn size', async () => {
  for (const img of FIGURE_SETS.flatMap((set) => [set.box, ...set.figures.map((f) => f.img)])) {
    assert.match(img, /^\//);
    for (const [copy, size] of [
      [smallImg(img), 360],
      [largeImg(img), 1200],
    ]) {
      assert.notEqual(copy, img);
      const { width, height } = await sharp(path.join('public', copy)).metadata();
      assert.ok(Math.max(width, height) <= size, `${copy} is ${width}x${height}`);
    }
  }
});
