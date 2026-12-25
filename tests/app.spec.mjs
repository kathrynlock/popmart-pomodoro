import { expect, test } from '@playwright/test';

const card = (page, title) => page.getByRole('button', { name: new RegExp(title) }).first();
const readSave = (page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('focus-friends-state')));
const totalFigures = (save) =>
  Object.values(save.collection).reduce((sum, count) => sum + count, 0);

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'skip', exact: true }).click();
});

test('creates, moves and deletes a task across reloads', async ({ page }) => {
  const title = 'Pack a lunch';
  await page.getByTitle('add a task').first().click();
  await page.getByPlaceholder('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await card(page, title).getByRole('button', { name: 'start ›' }).click();
  await page.reload();
  await card(page, title).getByRole('button', { name: 'done ›' }).click();
  await card(page, title).getByTitle('remove').click();
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
});

test('starting a task reveals it in a full in-progress column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  const title = 'Pack a lunch';
  await page.getByTitle('add a task').click();
  await page.getByPlaceholder('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await card(page, title).getByRole('button', { name: 'start ›' }).click();

  const progress = page.locator('main section').filter({ hasText: 'in progress' });
  await expect(card(progress, title)).toBeInViewport({ ratio: 0.99 });
});

test('dragging a task changes its column across reloads', async ({ page }) => {
  const title = 'Sketch the onboarding flow';
  const source = await page.getByText(title, { exact: true }).boundingBox();
  const target = await page.getByText('Morning pages', { exact: true }).boundingBox();
  await page.mouse.move(source.x + 10, source.y + 10);
  await page.mouse.down();
  await page.mouse.move(source.x + 35, source.y + 20, { steps: 5 });
  await page.mouse.move(target.x + 10, target.y + 10, { steps: 25 });
  await page.mouse.up();
  await expect(card(page, title).getByRole('button', { name: '‹ back' })).toBeVisible();
  await page.reload();
  await expect(card(page, title).getByRole('button', { name: '‹ back' })).toBeVisible();
  await expect(card(page, title).getByRole('button', { name: 'done ›' })).toHaveCount(0);
});

test('finishing a focus session earns one box and opening it saves one figure', async ({
  page,
}) => {
  const before = await readSave(page);
  // Stop the page's clock so a slow machine can't finish the session early.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(9_000);
  await expect(page.getByText('nice work!')).toBeHidden();
  await page.clock.runFor(2_000);
  await page.clock.resume();
  await expect(page.getByText('nice work!')).toBeVisible();
  await expect
    .poll(async () => (await readSave(page)).pending.length)
    .toBe(before.pending.length + 1);
  await page.getByRole('button', { name: 'open my blind box' }).click();
  await page.locator('button[title^="open a "]').first().click();
  await expect(page.getByRole('button', { name: 'see my shelf' })).toBeVisible();
  await expect.poll(async () => totalFigures(await readSave(page))).toBe(totalFigures(before) + 1);
  const revealed = await readSave(page);
  expect(revealed.pending).toHaveLength(before.pending.length);
  await page.reload();
  await page.getByRole('button', { name: /view my collection/ }).click();
  await expect(page.getByText('my collection', { exact: true })).toBeVisible();
  expect((await readSave(page)).collection).toEqual(revealed.collection);
});

test('opens an existing saved board in order and keeps new edits', async ({ page }) => {
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    save.tasks = [
      { id: 72, title: 'Saved second ID', desc: 'Old note', status: 'backlog' },
      { id: 15, title: 'Saved first ID', desc: '', status: 'backlog' },
    ];
    localStorage.setItem('focus-friends-state', JSON.stringify(save));
  });
  await page.reload();
  await expect(page.getByText(/^Saved .* ID$/)).toHaveText(['Saved second ID', 'Saved first ID']);
  await expect(page.getByText('Old note', { exact: true })).toBeVisible();
  await expect(page.getByText('Sketch the onboarding flow', { exact: true })).toHaveCount(0);
  await card(page, 'Saved second ID').getByTitle('remove').click();
  await page.reload();
  await expect(page.getByText(/^Saved .* ID$/)).toHaveText(['Saved first ID']);
  await card(page, 'Saved first ID').getByTitle('remove').click();
  await page.reload();
  await expect(page.getByTitle('remove')).toHaveCount(0);
});

test('the name in the greeting can be changed, cancelled and removed', async ({ page }) => {
  const input = page.getByRole('textbox', { name: 'your name' });
  await page.getByTitle('add your name').click();
  await input.fill('Robin');
  await input.press('Enter');
  await expect(page.getByText('hey there, Robin!')).toBeVisible();

  await page.getByTitle('change your name').click();
  await input.fill('Someone else');
  await input.press('Escape');
  await page.reload();
  await expect(page.getByText('hey there, Robin!')).toBeVisible();

  await page.getByTitle('change your name').click();
  await input.fill('');
  await input.press('Enter');
  await expect(page.getByText('hey there!')).toBeVisible();
});

test('can be installed as an app with its own icon', async ({ page }) => {
  const href = (rel) => page.locator(`link[rel="${rel}"]`).getAttribute('href');
  const manifest = await (await page.request.get(await href('manifest'))).json();
  expect(manifest).toMatchObject({ name: 'Focus Friends', start_url: '/', display: 'standalone' });

  const icons = [
    ...manifest.icons,
    { src: await href('apple-touch-icon'), sizes: '180x180' },
    { src: await href('icon'), sizes: '96x96' },
  ];
  // Decoding catches a missing file, because the server answers those with the page itself.
  const sizes = await page.evaluate(
    (sources) =>
      Promise.all(
        sources.map(async (src) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return `${image.naturalWidth}x${image.naturalHeight}`;
        }),
      ),
    icons.map((icon) => icon.src),
  );
  expect(sizes).toEqual(icons.map((icon) => icon.sizes));
});
