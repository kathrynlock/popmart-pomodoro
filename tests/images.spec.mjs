import { expect, test } from '@playwright/test';
import { FIGURE_SETS } from '../src/data/figures.ts';

const figures = FIGURE_SETS.flatMap((set) => set.figures);
const local = figures.filter((figure) => figure.img.startsWith('/'));

test.describe('with every figure collected', () => {
  test.beforeEach(async ({ page }) => {
    const collection = Object.fromEntries(figures.map(({ id }) => [id, 1]));
    await page.addInitScript(
      (save) => {
        if (!localStorage.getItem('focus-friends-state')) {
          localStorage.setItem('focus-friends-state', save);
        }
      },
      JSON.stringify({ collection, pending: [] }),
    );
    await page.goto('/');
    await page.getByRole('button', { name: 'skip', exact: true }).click();
    await page.getByRole('button', { name: /view my collection/ }).click();
  });

  test('the collection loads figures no larger than it draws them', async ({ page }) => {
    const images = page.locator('img[src^="/figures/"]');
    await expect(images).toHaveCount(local.length);
    const widths = await images.evaluateAll((all) =>
      Promise.all(all.map((img) => img.decode().then(() => img.naturalWidth))),
    );
    expect(Math.max(...widths)).toBeLessThanOrEqual(360);
  });

  test('a figure opened from the collection shows at once while its large picture loads', async ({
    page,
  }) => {
    let release;
    const held = new Promise((resolve) => (release = resolve));
    await page.route(/\/figures\/.+\.lg\.webp$/, async (route) => {
      await held;
      await route.continue();
    });
    const { name } = local.find((figure) => figure.img.endsWith('.jpg'));
    const tile = page.getByRole('img', { name, exact: true });
    await tile.evaluate((img) => img.decode());
    await tile.click();

    // Every picture in the detail card, with its box rounded to whole pixels.
    const hero = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('img')]
          .filter((img) => img.getBoundingClientRect().width > 300)
          .map((img) => {
            const { x, y, width } = img.getBoundingClientRect();
            return {
              alt: img.alt,
              loaded: img.complete && img.naturalWidth > 0,
              box: [x, y, width].map(Math.round).join(),
            };
          }),
      );
    await expect.poll(async () => (await hero()).some((img) => img.loaded)).toBe(true);
    // The stand-in and the large picture share one box, so nothing moves when it arrives.
    const waiting = await hero();
    expect(waiting).toHaveLength(2);
    expect(waiting[0].box).toBe(waiting[1].box);

    release();
    await expect
      .poll(async () => (await hero()).map(({ alt, loaded }) => ({ alt, loaded })))
      .toEqual([{ alt: name, loaded: true }]);
  });
});
