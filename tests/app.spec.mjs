import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { expectAccessible } from './axe.mjs';

const card = (page, title) => page.getByRole('listitem').filter({ hasText: title }).first();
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
  await page.getByLabel('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await card(page, title)
    .getByRole('button', { name: /^start / })
    .click();
  await page.reload();
  await card(page, title)
    .getByRole('button', { name: /^done / })
    .click();
  await card(page, title).getByTitle('remove').click();
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
});

test('two tabs share the tasks, and neither overwrites the other', async ({ page }) => {
  const second = await page.context().newPage();
  await second.goto('/');
  const add = async (tab, title) => {
    await tab.getByTitle('add a task').first().click();
    await tab.getByLabel('what needs doing?').fill(title);
    await tab.getByRole('button', { name: 'add it' }).click();
  };
  await add(page, 'From tab one');
  await expect(second.getByText('From tab one', { exact: true })).toBeVisible();
  await add(second, 'From tab two');
  await expect(page.getByText('From tab two', { exact: true })).toBeVisible();

  // A tab that hasn't heard about the other's save yet still keeps it.
  await second.evaluate(() =>
    window.addEventListener('storage', (event) => event.stopImmediatePropagation(), true),
  );
  await card(page, 'From tab one').getByTitle('remove').click();
  await add(second, 'Late');
  await page.reload();
  await expect(page.getByText('Late', { exact: true })).toBeVisible();
  await expect(page.getByText('From tab two', { exact: true })).toBeVisible();
  await expect(page.getByText('From tab one', { exact: true })).toHaveCount(0);
});

test('without browser storage, tasks last as long as the tab', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.getItem = Storage.prototype.setItem = () => {
      throw new Error('Blocked');
    };
  });
  await page.reload();
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  for (const title of ['First', 'Second']) {
    await page.getByTitle('add a task').first().click();
    await page.getByLabel('what needs doing?').fill(title);
    await page.getByRole('button', { name: 'add it' }).click();
  }
  await expect(page.getByText('First', { exact: true })).toBeVisible();
  await expect(page.getByText('Second', { exact: true })).toBeVisible();
});

test('starting a task reveals it in a full in-progress column', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 680 });
  const title = 'Pack a lunch';
  await page.getByTitle('add a task').click();
  await page.getByLabel('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await card(page, title)
    .getByRole('button', { name: /^start / })
    .click();

  const progress = page.locator('main section').filter({ hasText: 'in progress' });
  await expect(card(progress, title)).toBeInViewport({ ratio: 0.99 });
});

test('the confetti canvas is full-screen only while confetti falls', async ({ page }) => {
  const canvas = () =>
    page.evaluate(() => {
      const c = document.querySelector('canvas');
      return { width: c.width, height: c.height };
    });
  const full = await page.evaluate(() => ({
    width: innerWidth * devicePixelRatio,
    height: innerHeight * devicePixelRatio,
  }));
  await expect.poll(canvas).toEqual({ width: 0, height: 0 });
  await card(page, 'Write the blog intro')
    .getByRole('button', { name: /^done / })
    .click();
  expect(await canvas()).toEqual(full);
  await expect.poll(canvas, { timeout: 10_000 }).toEqual({ width: 0, height: 0 });
});

test('a figure on the shelf opens its details on a click and moves on a drag', async ({ page }) => {
  const shelf = page.locator('section').filter({ hasText: 'my shelf' });
  const figures = shelf.locator('button:has(img)');
  const names = () => figures.allInnerTexts();
  const [first, second] = await names();
  const details = page.getByText(/^from Nyota/);
  const source = await figures.filter({ hasText: first }).boundingBox();
  const target = await figures.filter({ hasText: second }).boundingBox();
  await page.mouse.move(source.x + 40, source.y + 40);
  await page.mouse.down();
  await page.mouse.move(target.x + 40, target.y + 40, { steps: 20 });
  await page.mouse.up();
  await expect.poll(names).toEqual([second, first]);
  await expect(details).toBeHidden();

  await shelf.getByRole('button', { name: first }).click();
  await expect(details).toBeVisible();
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
  await expect(card(page, title).getByRole('button', { name: /^back / })).toBeVisible();
  await page.reload();
  await expect(card(page, title).getByRole('button', { name: /^back / })).toBeVisible();
  await expect(card(page, title).getByRole('button', { name: /^done / })).toHaveCount(0);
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
  await expect(page.getByRole('button', { name: 'see my collection' })).toBeVisible();
  await expect.poll(async () => totalFigures(await readSave(page))).toBe(totalFigures(before) + 1);
  const revealed = await readSave(page);
  expect(revealed.pending).toHaveLength(before.pending.length);
  await page.reload();
  await page.getByRole('button', { name: /view my collection/ }).click();
  await expect(page.getByText('my collection', { exact: true })).toBeVisible();
  expect((await readSave(page)).collection).toEqual(revealed.collection);
});

test('the session clock shows the time that passed, even when timer callbacks are held back', async ({
  page,
}) => {
  const header = page.locator('header');
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  // fastForward fires each due timer at most once, as a hidden tab or a sleeping laptop does.
  await page.clock.fastForward(20 * 60_000);
  await expect(header).toContainText('20:00 / 45:00');
  // Pausing mid-second keeps the part second, and paused time doesn't count.
  for (let i = 0; i < 5; i++) {
    await page.clock.runFor(400);
    await page.getByRole('button', { name: 'pause' }).click();
    await page.clock.fastForward(5 * 60_000);
    await page.getByRole('button', { name: 'resume' }).click();
  }
  await expect(header).toContainText('20:02 / 45:00');
  await page.getByTitle('end session').click();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await page.clock.fastForward(60_000);
  await expect(header).toContainText('1:00 / 45:00');
});

test('a pomodoro block that ends in a hidden tab completes once, at its own end time', async ({
  page,
}) => {
  const before = await readSave(page);
  const start = Date.now() + 60_000;
  await page.clock.install();
  await page.clock.pauseAt(start);
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /pomodoro/ }).click();
  await page.getByRole('button', { name: /^start · 25 \+ 5 min/ }).click();
  // A hidden tab can go without a single timer callback: only the clock moves.
  await page.clock.setSystemTime(start + 40 * 60_000);
  await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange'));
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.getByText('focus block done!')).toBeVisible();
  // The history keeps when the block ended, not when the tab noticed.
  await expect
    .poll(async () => (await readSave(page)).sessions.at(-1)?.endedAt)
    .toBe(start + 25 * 60_000);
  await page.clock.runFor(5_000);
  await page.getByRole('button', { name: 'take a 5 min break' }).click();
  await expect(page.getByText('focus block done!')).toBeHidden();
  await expect(page.locator('header')).toContainText('0:00 / 5:00');
  await page.clock.runFor(5 * 60_000 + 1_000);
  await expect(page.getByText("break's over!")).toBeVisible();
  await page.getByRole('button', { name: 'start focus' }).click();
  await expect(page.getByText("break's over!")).toBeHidden();
  await expect(page.locator('header')).toContainText('0:00 / 25:00');
  await page.clock.runFor(3_000);
  await expect(page.locator('header')).toContainText('0:03 / 25:00');
  expect((await readSave(page)).pending).toHaveLength(before.pending.length + 1);
});

test('a running timer survives a reload, a pause and a closed app, and earns one box', async ({
  page,
}) => {
  const header = page.locator('header');
  const before = await readSave(page);
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByLabel("what's it for?").selectOption({ label: 'Write the blog intro' });
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await page.clock.runFor(60_000);
  await page.reload();
  await expect(page.getByTitle('end session')).toBeVisible();
  await expect(header).toContainText(/1:0\d \/ 45:00/);
  await expect(header).toContainText('focusing on: Write the blog intro');

  await page.getByRole('button', { name: 'pause' }).click();
  await page.reload();
  await expect(page.getByTitle('end session')).toBeVisible();
  await page.clock.runFor(60_000);
  await expect(header).toContainText('paused');
  await expect(header).toContainText(/1:0\d \/ 45:00/);
  await page.getByRole('button', { name: 'resume' }).click();

  // The time runs out while the app is closed.
  const end = await page.evaluate(
    () => JSON.parse(localStorage.getItem('focus-friends-timer')).timer.endsAt,
  );
  await page.goto('/privacy');
  await page.clock.setSystemTime(end + 3 * 60 * 60_000);
  await page.goto('/');
  // The clock is still paused, and the app can need a timer to put the window up.
  await page.clock.runFor(1_000);
  await expect(page.getByText('you focused on “Write the blog intro”')).toBeVisible();
  const finished = await readSave(page);
  expect(finished.pending).toHaveLength(before.pending.length + 1);
  expect(finished.sessions).toMatchObject([
    { endedAt: end, seconds: 45 * 60, task: 'Write the blog intro' },
  ]);
  await page.reload();
  await expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();
  await page.clock.runFor(3_000);
  expect((await readSave(page)).pending).toEqual(finished.pending);
});

test('an ended session stays ended after a reload', async ({ page }) => {
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await page.reload();
  await page.getByTitle('end session').click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();
});

// Stands in for the browser's sound and notifications, and records what the app asks for.
async function recordAlerts(page, permission) {
  await page.addInitScript((granted) => {
    window.alerts = { notes: 0, notices: [], asked: 0 };
    window.OscillatorNode = class extends OscillatorNode {
      start(when) {
        window.alerts.notes++;
        super.start(when);
      }
    };
    window.Notification = class extends EventTarget {
      static permission = 'default';
      static requestPermission() {
        window.alerts.asked++;
        this.permission = granted;
        return Promise.resolve(granted);
      }
      constructor(title, options) {
        super();
        window.alerts.notices.push({ title, silent: options.silent });
      }
    };
    document.hasFocus = () => false;
  }, permission);
  await page.reload();
}
const alerts = (page) => page.evaluate(() => window.alerts);

test('the end of a focus block and of a break each chime and notify once', async ({ page }) => {
  await recordAlerts(page, 'granted');
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await expect(page).toHaveTitle('Focus Friends');
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /pomodoro/ }).click();
  expect((await alerts(page)).asked).toBe(0);
  await page.getByRole('button', { name: /notification off/ }).click();
  await expect(page.getByRole('button', { name: /notification on/ })).toBeVisible();
  await page.getByRole('button', { name: /^start · 25 \+ 5 min/ }).click();
  await expect(page).toHaveTitle('25:00 focus · Focus Friends');
  await page.clock.runFor(61_000);
  await expect(page).toHaveTitle('23:59 focus · Focus Friends');
  await page.getByRole('button', { name: 'pause' }).click();
  await expect(page).toHaveTitle('23:59 paused · Focus Friends');
  await page.getByRole('button', { name: 'resume' }).click();
  expect(await alerts(page)).toEqual({ notes: 0, notices: [], asked: 1 });

  await page.clock.fastForward(24 * 60_000);
  await expect(page.getByText('focus block done!')).toBeVisible();
  await expect(page).toHaveTitle(/time's up!/);
  await page.clock.runFor(300);
  const focusNotice = { title: "time's up!", silent: true };
  await expect.poll(() => alerts(page)).toEqual({ notes: 3, notices: [focusNotice], asked: 1 });

  await page.getByRole('button', { name: 'take a 5 min break' }).click();
  await expect(page).toHaveTitle('5:00 break · Focus Friends');
  await page.clock.fastForward(5 * 60_000 + 1_000);
  await expect(page).toHaveTitle(/break's over!/);
  await page.clock.runFor(300);
  await expect
    .poll(() => alerts(page))
    .toEqual({
      notes: 6,
      notices: [focusNotice, { title: "break's over!", silent: true }],
      asked: 1,
    });
  await page.getByRole('button', { name: "i'm done for now" }).click();
  await expect(page).toHaveTitle('Focus Friends');
});

test('tabs share one timer, which earns one box and alerts once', async ({ page }) => {
  await recordAlerts(page, 'granted');
  const before = await readSave(page);
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  const second = await page.context().newPage();
  await recordAlerts(second, 'granted');
  await second.goto('/');
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /notification off/ }).click();
  await page.getByLabel("what's it for?").selectOption({ label: 'Write the blog intro' });
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await expect(second.locator('header')).toContainText('focusing on: Write the blog intro');

  // Either tab controls it.
  await second.getByRole('button', { name: 'pause' }).click();
  await expect(page.locator('header')).toContainText('paused');
  await page.clock.runFor(60_000);
  await page.getByRole('button', { name: 'resume' }).click();
  await expect(second.locator('header')).toContainText('0:00 / 45:00');
  await expect(second.locator('header')).not.toContainText('paused');

  await page.clock.fastForward(45 * 60_000);
  await second.clock.runFor(1_000);
  for (const tab of [page, second]) await expect(tab.getByText('nice work!')).toBeVisible();
  // The browser can take a moment to play sound, and a chime that's too late is dropped.
  const notes = async () => (await alerts(page)).notes + (await alerts(second)).notes;
  await expect.poll(notes).toBe(3);
  await page.clock.runFor(2_000);
  const [mine, theirs] = await Promise.all([alerts(page), alerts(second)]);
  expect(mine.notes + theirs.notes).toBe(3);
  expect(mine.notices.length + theirs.notices.length).toBeLessThanOrEqual(1);
  const finished = await readSave(page);
  expect(finished.pending).toHaveLength(before.pending.length + 1);
  expect(finished.sessions).toHaveLength(1);

  // A box opened in one tab stays opened, whatever the other tab saves next.
  await page.getByRole('button', { name: 'open my blind box' }).click();
  await page.locator('button[title^="open a "]').first().click();
  await page.clock.runFor(3_000);
  await expect(page.getByRole('button', { name: 'see my collection' })).toBeVisible();
  await second.getByRole('button', { name: 'save it for later' }).click();
  await second.getByRole('button', { name: 'start session', exact: true }).click();
  await second.getByRole('button', { name: '25 min', exact: true }).click();
  const after = await readSave(second);
  expect(after.pending).toHaveLength(before.pending.length);
  expect(totalFigures(after)).toBe(totalFigures(before) + 1);
});

test('turning sound or notifications on or off reaches the other open tabs', async ({ page }) => {
  await recordAlerts(page, 'granted');
  const second = await page.context().newPage();
  await recordAlerts(second, 'granted');
  await second.goto('/');
  for (const tab of [page, second]) {
    await tab.getByRole('button', { name: 'start session', exact: true }).click();
  }
  // A real browser gives permission to every tab of the site at once.
  await second.evaluate(() => Notification.requestPermission());
  await page.getByRole('button', { name: /sound on/ }).click();
  await page.getByRole('button', { name: /notification off/ }).click();
  await expect(second.getByRole('button', { name: /sound off/ })).toBeVisible();
  await expect(second.getByRole('button', { name: /notification on/ })).toBeVisible();

  // What the other tab saves next keeps the choice, and it can change it back.
  await second.getByRole('button', { name: '25 min', exact: true }).click();
  await expect.poll(async () => (await readSave(second)).timerMins).toBe(25);
  expect(await readSave(page)).toMatchObject({ sound: false, notify: true });
  await second.getByRole('button', { name: /sound off/ }).click();
  await expect(page.getByRole('button', { name: /sound on/ })).toBeVisible();
});

test('sound stays off once turned off, and blocked notifications say so', async ({ page }) => {
  await recordAlerts(page, 'denied');
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: /sound on/ }).click();
  await expect(page.getByText(/your browser is blocking notifications/)).toBeHidden();
  await page.getByRole('button', { name: /notification off/ }).click();
  await expect(page.getByText(/your browser is blocking notifications/)).toBeVisible();
  await page.reload();
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await expect(page.getByRole('button', { name: /sound off/ })).toBeVisible();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(11_000);
  await expect(page.getByText('nice work!')).toBeVisible();
  await page.clock.runFor(3_000);
  expect(await alerts(page)).toEqual({ notes: 0, notices: [], asked: 0 });
});

test('a blind box loads its figure while it shakes and shows it only at the reveal', async ({
  page,
}) => {
  const before = await readSave(page);
  const requested = [];
  const standIn = fileURLToPath(new URL('../public/boxes/nyota-seasons.png', import.meta.url));
  await page.route(/\/figures\//, (route) => {
    requested.push(route.request().url());
    return route.fulfill({ path: standIn });
  });
  // Stop the page's clock so the shake lasts until the test moves it on.
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  // Picks the secret, which the box preview never shows.
  await page.evaluate(() => {
    Math.random = () => 0.9999;
  });
  await page.getByTitle('open your blind boxes').click();
  // A click without hovering, so the preview loads nothing.
  await page.getByTitle('open a Nyota — I Am the Seasons box').dispatchEvent('click');

  await expect(page.getByText('hold tight…')).toBeVisible();
  await expect.poll(() => requested.length).toBe(1);
  const name = 'Walking Into Spring';
  expect(await page.locator('body').ariaSnapshot()).not.toContain(name);
  await expect(page.locator(`img[alt="${name}"]`)).toHaveCount(0);
  await expect(page.getByText(name)).toHaveCount(0);
  expect(await readSave(page)).toEqual(before);

  await page.clock.runFor(2_000);
  const figure = page.getByRole('img', { name });
  await expect(figure).toBeVisible();
  await expect.poll(() => figure.evaluate((img) => img.currentSrc)).toBe(requested[0]);
  await expect.poll(async () => totalFigures(await readSave(page))).toBe(totalFigures(before) + 1);
  const revealed = await readSave(page);
  expect(revealed.pending).toHaveLength(before.pending.length - 1);
  expect(revealed.collection['ny-secret'] ?? 0).toBe((before.collection['ny-secret'] ?? 0) + 1);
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
    { src: await href('icon'), sizes: '64x64' },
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

const historyWindow = (page) => page.getByRole('dialog', { name: 'focus history' });
const days = (page) =>
  historyWindow(page).getByRole('list', { name: 'focus time each day' }).getByRole('button');

async function finishSession(page, minutes) {
  await page.getByRole('button', { name: `${minutes} min`, exact: true }).click();
  await page.getByRole('button', { name: `start · ${minutes} min` }).click();
  await page.clock.runFor(minutes * 60_000 + 1_000);
  await expect(page.getByText('nice work!')).toBeVisible();
}

test('a session for a task moves it along and shows up in the focus history', async ({ page }) => {
  // Noon, so the session doesn't end on the next day.
  await page.clock.install({ time: new Date().setHours(12, 0, 0, 0) });
  await page.getByRole('button', { name: 'focus history' }).click();
  await expect(historyWindow(page)).toContainText("finish a focus session and it'll show up here");
  await page.getByTitle('close').click();

  const column = (name) => page.locator('main section').filter({ hasText: name });
  await expect(column('backlog').getByText("Reply to Mia's email")).toBeVisible();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  const picker = page.getByLabel("what's it for?");
  await expect(picker.locator('option', { hasText: 'Morning pages' })).toHaveCount(0);
  await picker.selectOption({ label: "Reply to Mia's email" });
  await finishSession(page, 15);
  await expect(column('in progress').getByText("Reply to Mia's email")).toBeVisible();
  await page.getByRole('button', { name: 'mark it done' }).click();
  await expect(page.getByText("“Reply to Mia's email” is done!")).toBeVisible();
  await expect(column('done').getByText("Reply to Mia's email")).toBeVisible();
  await page.getByRole('button', { name: 'save it for later' }).click();

  // Too short to record.
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await expect(picker).toHaveValue('');
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(11_000);
  await page.getByRole('button', { name: 'save it for later' }).click();

  await page.reload();
  await page.getByRole('button', { name: 'focus history' }).click();
  await expect(days(page).last()).toHaveAccessibleName(/: 15 min in 1 session$/);
  await expect(historyWindow(page).getByText("Reply to Mia's email")).toBeVisible();
});

test('the timer shows its task, and deleting the task leaves the session alone', async ({
  page,
}) => {
  await page.clock.install();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByLabel("what's it for?").selectOption({ label: 'Water the plants' });
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await page.getByRole('button', { name: 'start · 15 min' }).click();
  await expect(page.getByText('focusing on: Water the plants')).toBeVisible();
  await card(page, 'Water the plants').getByTitle('remove').click();
  await page.clock.runFor(15 * 60_000 + 1_000);
  await expect(page.getByText('nice work!')).toBeVisible();
  await expect(page.getByRole('button', { name: 'mark it done' })).toHaveCount(0);
  await page.getByRole('button', { name: 'save it for later' }).click();
  await page.getByRole('button', { name: 'focus history' }).click();
  await expect(historyWindow(page).getByText('Water the plants')).toBeVisible();
});

test('the focus history adds up the last seven days', async ({ page }) => {
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    const session = (id, daysAgo, minutes, task) => {
      const day = new Date();
      day.setDate(day.getDate() - daysAgo);
      return { id, endedAt: day.setHours(0, 5), seconds: minutes * 60, task };
    };
    save.sessions = [
      session('a', 7, 60, 'Too old'),
      session('b', 6, 50, 'Write'),
      session('c', 1, 25, null),
      session('d', 1, 25, 'Write'),
      { id: 'broken' },
    ];
    localStorage.setItem('focus-friends-state', JSON.stringify(save));
  });
  await page.reload();
  await page.getByRole('button', { name: 'focus history' }).click();
  const history = historyWindow(page);
  await expect(history).toContainText('not yet');
  await expect(history).toContainText('1 h 40 min');
  await expect(days(page)).toHaveCount(7);
  await expect(days(page).first()).toHaveAccessibleName(/: 50 min in 1 session$/);
  await expect(days(page).nth(5)).toHaveAccessibleName(/: 50 min in 2 sessions$/);
  await expect(days(page).last()).toHaveAccessibleName(/: no sessions$/);
  await expect(history.getByText('minutes a day')).toBeVisible();
  await days(page).nth(5).click();
  await expect(history.getByText(/: 50 min in 2 sessions$/)).toBeVisible();
  await expect(history.getByText('Too old')).toHaveCount(0);
  await expect(history.getByRole('listitem').filter({ hasText: 'Write' })).toContainText(
    '1 h 15 min',
  );
  await expect(history.getByRole('listitem').filter({ hasText: 'no task picked' })).toContainText(
    '25 min',
  );
});

test('every button and field has its own name, a heading above it and room to tap', async ({
  page,
}) => {
  const check = async (scope, where) => {
    const controls = await scope.evaluate((root) =>
      [...root.querySelectorAll('button, a, input, textarea, select')]
        .filter((element) => element.checkVisibility())
        .map((element) => {
          const { width, height } = element.getBoundingClientRect();
          const words = (element.ariaLabel ?? element.labels?.[0]?.textContent ?? element.innerText)
            .replaceAll(/\s+/g, ' ')
            .trim();
          return { words, size: Math.min(width, height), off: element.disabled };
        }),
    );
    expect(controls.length, where).toBeGreaterThan(0);
    for (const { words, size } of controls) {
      expect(words, where).toMatch(/[a-z0-9]{2}/i);
      expect(size, `${where}: ${words}`).toBeGreaterThanOrEqual(24);
    }
    const names = controls.filter(({ off }) => !off).map(({ words }) => words);
    expect(names, where).toEqual([...new Set(names)]);
    await expect(scope.getByRole('heading', { level: 1 }), where).toHaveCount(1);
  };
  const button = (name) => page.getByRole('button', { name });

  await check(page.locator('body'), 'the page');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    'backlog',
    'in progress',
    'done',
    'my shelf',
  ]);
  const inProgress = page.locator('main section').filter({ hasText: 'in progress' });
  await expect(inProgress.getByRole('listitem')).toHaveCount(2);

  for (const opener of [
    button('start session'),
    button('add a task'),
    button(/^open your blind boxes/),
    button('focus history'),
    button(/view my collection/),
    page.locator('section').getByRole('button', { name: 'Genesis' }),
  ]) {
    await opener.click();
    await check(
      page.getByRole('dialog'),
      await page.getByRole('dialog').getAttribute('aria-label'),
    );
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  await button('start session').click();
  const session = page.getByRole('dialog');
  const chosen = session.locator('[aria-pressed="true"]');
  await expect(chosen).toHaveText([/just a timer/, '45 min', /sound on/, '']);
  await session.getByRole('button', { name: 'sky box' }).click();
  await session.getByRole('button', { name: '5 minutes more' }).click();
  await expect(session.getByText('50:00')).toBeVisible();
  await expect(chosen).toHaveText([/just a timer/, /sound on/, '']);
  await expect(chosen.last()).toHaveAccessibleName('sky box');
  await session.getByRole('button', { name: /pomodoro/ }).click();
  await check(session, 'pomodoro');
});

test('the page and every window follow the accessibility rules', async ({ page }) => {
  const button = (name) => page.getByRole('button', { name });
  const dialog = page.getByRole('dialog');
  const checkWindow = async (opener, where) => {
    await opener.click();
    await expect(dialog).toBeVisible();
    await expectAccessible(page, where);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  };

  await expectAccessible(page, 'the page');
  await checkWindow(button('start session'), 'start session');
  await checkWindow(button('add a task').first(), 'add a task');
  await checkWindow(button(/^open your blind boxes/), 'blind boxes');
  await checkWindow(button('focus history'), 'focus history');
  await checkWindow(button(/view my collection/), 'collection');
  await checkWindow(page.locator('section').getByRole('button', { name: 'Genesis' }), 'a figure');

  await page.setViewportSize({ width: 390, height: 844 });
  await expectAccessible(page, 'on a phone');
  await page.evaluate(() => localStorage.removeItem('focus-friends-user-name'));
  await page.reload();
  await expect(dialog).toBeVisible();
  await expectAccessible(page, 'the welcome');
  for (const path of ['/privacy.html', '/terms.html']) {
    await page.goto(path);
    await expectAccessible(page, path);
  }
});

test('a note stops at what the server takes', async ({ page }) => {
  await page.getByRole('button', { name: 'add a task' }).click();
  const note = page.getByLabel('a note or two (optional)');
  await note.fill('x'.repeat(2_999));
  await note.press('End');
  await note.pressSequentially('yz');
  await expect(note).toHaveValue(`${'x'.repeat(2_999)}y`);
});

test('Enter in the title adds the task', async ({ page }) => {
  await page.getByRole('button', { name: 'add a task' }).click();
  await page.getByLabel('what needs doing?').fill('Typed quickly');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card(page, 'Typed quickly')).toBeVisible();
});

// The lowest contrast between text and what's behind it, with the text that has it.
const faintest = (scope) =>
  scope.evaluate((root) => {
    const rgba = (color) => {
      const [r, g, b, a = 1] = color.match(/[\d.]+/g).map(Number);
      return { rgb: [r, g, b], a };
    };
    const over = (top, below) => top.rgb.map((c, i) => c * top.a + below[i] * (1 - top.a));
    const light = (rgb) => {
      const [r, g, b] = rgb.map((c) =>
        c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let worst = { ratio: 21, text: '' };
    for (const element of root.querySelectorAll('*')) {
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.data)
        .join('');
      if (!/[a-z0-9]/i.test(text) || !element.checkVisibility() || element.matches(':disabled')) {
        continue;
      }
      const layers = [];
      for (let e = element; e; e = e.parentElement) {
        const style = getComputedStyle(e);
        const stops = style.backgroundImage.startsWith('linear')
          ? style.backgroundImage.match(/rgba?\([^)]*\)/g).map(rgba)
          : [rgba(style.backgroundColor)];
        // Behind dark text, the darkest part of a gradient is the hardest to read on.
        layers.push(stops.sort((a, b) => light(a.rgb) - light(b.rgb))[0]);
        if (layers.at(-1).a === 1) break;
      }
      const behind = layers.reduceRight((below, layer) => over(layer, below), [251, 247, 240]);
      const [low, high] = [
        light(over(rgba(getComputedStyle(element).color), behind)),
        light(behind),
      ].sort((a, b) => a - b);
      const ratio = (high + 0.05) / (low + 0.05);
      if (ratio < worst.ratio) worst = { ratio, text };
    }
    return worst;
  });

test('text stands out from what is behind it', async ({ page }) => {
  const check = async (scope) => {
    const { ratio, text } = await faintest(scope);
    expect(ratio, text).toBeGreaterThanOrEqual(4.5);
  };
  const button = (name) => page.getByRole('button', { name });
  const dialog = page.getByRole('dialog');

  await check(page.locator('body'));
  for (const opener of [
    button('add a task'),
    button('focus history'),
    button(/view my collection/),
    page.locator('section').getByRole('button', { name: 'Genesis' }),
    button('start session'),
  ]) {
    await opener.click();
    await check(dialog);
    await page.keyboard.press('Escape');
  }

  await button(/^open your blind boxes/).click();
  await check(dialog);
  await dialog
    .getByTitle(/^open a/)
    .first()
    .click();
  await check(dialog);
  await expect(dialog.getByRole('button', { name: 'see my collection' })).toBeVisible();
  await check(dialog);
  await page.keyboard.press('Escape');

  await button('start session').click();
  await dialog.getByRole('button', { name: /pomodoro/ }).click();
  await check(dialog);
  await dialog.getByRole('button', { name: /^start ·/ }).click();
  await check(page.locator('header'));
});

test('text grows with the browser’s own text size, and nothing is cut off', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const button = (name) => page.getByRole('button', { name });
  const size = () =>
    button('start session').evaluate((element) =>
      Number.parseFloat(getComputedStyle(element).fontSize),
    );
  const before = await size();
  await page.addInitScript(() => {
    addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = '200%'));
  });
  await page.evaluate(() => localStorage.removeItem('focus-friends-user-name'));
  await page.reload();

  // The welcome is now taller than the screen, so it has to scroll from its top.
  const dialog = page.getByRole('dialog');
  await dialog.evaluate((element) => (element.scrollTop = 0));
  await expect(dialog.getByRole('heading')).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('link', { name: 'terms' }).scrollIntoViewIfNeeded();
  await expect(dialog.getByRole('link', { name: 'terms' })).toBeInViewport({ ratio: 1 });
  await dialog.getByRole('button', { name: 'skip' }).click();
  expect(await size()).toBe(before * 2);

  // Signed in or out, the links beside "my shelf" wrap onto more lines.
  const links = page.locator('section').filter({ hasText: 'my shelf' }).getByRole('button');
  for (const link of await links.all()) {
    const { x, width } = await link.boundingBox();
    expect(x + width, await link.innerText()).toBeLessThanOrEqual(390);
  }
  const name = page.locator('section').getByText('Genesis', { exact: true });
  expect(await name.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(2);
  await button('start session').click();
  const number = await dialog.getByText('45:00').evaluate((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect().right;
  });
  const more = dialog.getByRole('button', { name: '5 minutes more' });
  expect(number).toBeLessThanOrEqual((await more.boundingBox()).x);
  expect(await more.evaluate((element) => element.offsetWidth)).toBe(44);
});

test('the keyboard keeps its place when what it pressed goes away', async ({ page }) => {
  const press = async (locator) => {
    await locator.focus();
    await page.keyboard.press('Enter');
  };
  // A moving card has a copy outside #root.
  const app = page.locator('#root');
  const button = (name) => app.getByRole('button', { name });
  const task = (title) => app.getByRole('group', { name: title });

  await press(button('start Sketch the onboarding flow'));
  await expect(button('done Sketch the onboarding flow')).toBeVisible();
  await expect(task('Sketch the onboarding flow')).toBeFocused();
  await press(button('remove Write the blog intro'));
  await expect(task('Water the plants')).toBeFocused();
  await press(button('remove Morning pages'));
  await expect(page.getByRole('heading', { name: 'done' })).toBeFocused();

  await press(button('add your name'));
  await page.keyboard.type('Sam');
  await page.keyboard.press('Enter');
  await expect(button('change your name')).toBeFocused();

  await press(button('start session'));
  await press(button(/^start ·/));
  await expect(page.getByRole('group', { name: 'session timer' })).toBeFocused();
  await press(button('end session'));
  await expect(button('start session')).toBeFocused();

  await press(button(/^open your blind boxes/));
  await press(page.getByTitle(/^open a/).first());
  await expect(page.getByRole('heading', { name: 'ooh… what could it be?' })).toBeFocused();
  const next = button('back to my board');
  await expect(next).toBeFocused();
  const figure = await page.getByRole('dialog').getByRole('heading').innerText();
  await expect(next).toHaveAccessibleDescription(new RegExp(`^${figure} .+`));
  await page.keyboard.press('Enter');
  // The gift button went with the last box.
  await expect(button('start session')).toBeFocused();
});

const focusIn = (locator) =>
  locator.evaluate((element) => element.contains(document.activeElement));

test('every window keeps the keyboard inside, closes on Escape and gives the focus back', async ({
  page,
}) => {
  const button = (name) => page.getByRole('button', { name });
  const windows = [
    [button('start session'), 'start a session'],
    [page.getByTitle('add a task').first(), 'add a task'],
    [button(/^open your blind boxes/), 'blind box'],
    [button('focus history'), 'focus history'],
    [button(/view my collection/), 'my collection'],
    [page.locator('section').getByRole('button', { name: 'Genesis' }), 'Genesis'],
  ];
  for (const [opener, name] of windows) {
    await opener.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name, exact: true });
    await expect(dialog).toBeVisible();
    expect(await focusIn(dialog), name).toBe(true);
    // The browser's own toolbar comes after the last button, and the page never does.
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press('Tab');
      expect(
        await page.evaluate(
          () =>
            document.activeElement === document.body || !!document.activeElement.closest('dialog'),
        ),
        name,
      ).toBe(true);
    }
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(opener).toBeFocused();
  }
});

test('a figure opened from the collection closes back to it', async ({ page }) => {
  await page.getByRole('button', { name: /view my collection/ }).click();
  const collection = page.getByRole('dialog', { name: 'my collection' });
  await collection.getByRole('button', { name: 'Genesis' }).click();
  await expect(page.getByRole('dialog', { name: 'Genesis' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Genesis' })).toHaveCount(0);
  await expect(collection).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(collection).toHaveCount(0);
});

test('Escape can’t skip the welcome or an opening box, and confetti falls in front', async ({
  page,
}) => {
  await page.evaluate(() => localStorage.removeItem('focus-friends-user-name'));
  await page.reload();
  const welcome = page.getByRole('dialog', { name: 'welcome' });
  await expect(page.getByPlaceholder('your name')).toBeFocused();
  // Chrome lets a second Escape past a dialog that refuses the first.
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await expect(welcome).toBeVisible();
  await welcome.getByRole('button', { name: 'skip' }).click();

  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  await page.getByRole('button', { name: /^open your blind boxes/ }).click();
  const box = page.getByRole('dialog', { name: 'blind box' });
  await box
    .getByTitle(/^open a/)
    .first()
    .click();
  await expect(box.getByText('ooh… what could it be?')).toBeVisible();
  for (let i = 0; i < 3; i++) await page.keyboard.press('Escape');
  await page.clock.runFor(2_000);
  const button = box.getByRole('button', { name: 'back to my board' });
  await expect(button).toBeVisible();

  // The button sits on the opaque card, so only a canvas in front of it can change how it looks.
  const canvas = page.locator('canvas');
  await canvas.evaluate((element) => (element.style.background = 'rgb(255, 0, 0)'));
  const covered = await button.screenshot({ animations: 'disabled' });
  await canvas.evaluate((element) => (element.style.visibility = 'hidden'));
  expect(covered.equals(await button.screenshot({ animations: 'disabled' }))).toBe(false);
});

test.describe('with motion', () => {
  test.use({ reducedMotion: 'no-preference' });

  // The floating decorations: five in the background and the gift icon.
  const floats = (page) =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((a) => a.animationName === 'ffFloat')
        .map((a) => ({ state: a.playState, time: a.currentTime })),
    );
  const states = async (page) => [...new Set((await floats(page)).map((a) => a.state))];

  test('decorations hold still behind modals and pick up where they stopped', async ({ page }) => {
    await expect.poll(async () => (await floats(page)).length).toBe(6);
    await expect.poll(() => states(page)).toEqual(['running']);

    await page.getByRole('button', { name: /view my collection/ }).click();
    await expect.poll(() => states(page)).toEqual(['paused']);
    const stopped = await floats(page);
    await page.waitForTimeout(2_000);
    expect(await floats(page)).toEqual(stopped);
    await page.getByRole('button', { name: 'close', exact: true }).click();
    await expect(page.getByText('all your figures')).toBeHidden();
    await expect.poll(() => states(page)).toEqual(['running']);
    const resumed = await floats(page);
    resumed.forEach(({ time }, i) => expect(time - stopped[i].time).toBeLessThan(1_000));

    await page.getByRole('button', { name: 'focus history' }).click();
    await expect.poll(() => states(page)).toEqual(['paused']);
    await page.getByTitle('close').click();
    await expect.poll(() => states(page)).toEqual(['running']);

    // They stay still when a modal closes because the timer it started is running.
    await page.clock.install();
    await page.clock.pauseAt(Date.now() + 60_000);
    await page.getByRole('button', { name: 'start session', exact: true }).click();
    await expect.poll(() => states(page)).toEqual(['paused']);
    await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
    await expect(page.getByText('focusing…')).toBeVisible();
    expect(await states(page)).toEqual(['paused']);
  });

  test('decorations hold still behind the first-run name prompt', async ({ page }) => {
    await page.evaluate(() => localStorage.removeItem('focus-friends-user-name'));
    await page.reload();
    await expect(page.getByText('what should we call you?')).toBeVisible();
    await expect.poll(() => states(page)).toEqual(['paused']);
    await page.getByRole('button', { name: 'skip', exact: true }).click();
    await expect.poll(() => states(page)).toEqual(['running']);
  });
});

test('shows the board and its fonts when Google Fonts never answers', async ({ page }) => {
  // A network that blocks Google holds these requests open. The app must not wait for them.
  const fontHostRequests = [];
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    fontHostRequests.push(route.request().url()),
  );
  await page.reload();
  await expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();
  const loaded = await page.evaluate(async () => [
    (await document.fonts.load('900 16px Nunito')).length,
    (await document.fonts.load('600 16px Fredoka')).length,
  ]);
  expect(loaded).toEqual([1, 1]);
  expect(fontHostRequests).toEqual([]);
});

test('a removed task can be put back where it was, by button or keyboard', async ({ page }) => {
  const titles = () => page.locator('main section').first().getByRole('group');
  await expect(titles()).toHaveCount(2);
  const undo = page.getByRole('button', { name: 'undo' });
  const first = page.getByRole('group', { name: 'Sketch the onboarding flow' });

  await page.getByRole('button', { name: 'remove Sketch the onboarding flow' }).click();
  await expect(titles()).toHaveCount(1);
  await undo.click();
  await expect(titles().first()).toHaveAccessibleName('Sketch the onboarding flow');
  await expect(first).toBeFocused();
  await expect(undo).toHaveCount(0);

  // The last of its column goes back after the one before it.
  await page.getByRole('button', { name: 'remove Reply to Mia' }).click();
  await expect(titles()).toHaveCount(1);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(titles().last()).toHaveAccessibleName(/Reply to Mia/);
  await page.reload();
  await expect(titles().first()).toHaveAccessibleName('Sketch the onboarding flow');
  await expect(titles()).toHaveCount(2);

  // The offer goes away, but not while someone is about to take it.
  await page.clock.install();
  await page.getByRole('button', { name: 'remove Sketch the onboarding flow' }).click();
  await undo.hover();
  await page.clock.runFor(20_000);
  await expect(undo).toBeVisible();
  await page.mouse.move(5, 5);
  await page.clock.runFor(9_000);
  await expect(undo).toHaveCount(0);
  await page.keyboard.press('ControlOrMeta+z');
  await expect(titles()).toHaveCount(1);
});

test('an ended session can be picked up again, without the time in between', async ({ page }) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  const timer = page.getByRole('group', { name: 'session timer' });
  const undo = page.getByRole('button', { name: 'undo' });
  await page.getByRole('button', { name: 'start Sketch the onboarding flow' }).click();
  await page.getByRole('button', { name: 'start session' }).click();
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await page.clock.runFor(60_000);
  await expect(timer).toContainText('1:00');

  await page.getByRole('button', { name: 'end session' }).click();
  await expect(timer).toHaveCount(0);
  await page.clock.runFor(5_000);
  await undo.click();
  await expect(timer).toContainText('focusing…');
  await expect(timer).toContainText('1:00');
  await page.clock.runFor(1_000);
  await expect(timer).toContainText('1:01');
  await expect(page.locator('header')).toContainText('focusing on: Sketch the onboarding flow');

  // A paused one comes back paused, and stays after a reload.
  await page.getByRole('button', { name: 'pause' }).click();
  await page.getByRole('button', { name: 'end session' }).click();
  await undo.click();
  await expect(timer).toContainText('paused');
  await page.reload();
  await expect(timer).toContainText('paused');
  await expect(timer).toContainText('1:01');

  // It never replaces a session started since.
  await page.getByRole('button', { name: 'end session' }).click();
  await page.getByRole('button', { name: 'start session' }).click();
  await page.getByRole('button', { name: /^start · 45 min/ }).click();
  await undo.click();
  await expect(timer).toContainText('0:00');
});

test('the task just started is picked for the session, until it is finished elsewhere', async ({
  page,
}) => {
  const picker = page.getByLabel("what's it for?");
  const chosen = picker.locator('option:checked');
  const open = () => page.getByRole('button', { name: 'start session' }).click();
  await open();
  await expect(chosen).toHaveText('nothing in particular');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'start Sketch the onboarding flow' }).click();
  await open();
  await expect(chosen).toHaveText('Sketch the onboarding flow');

  const second = await page.context().newPage();
  await second.goto('/');
  await second.getByRole('button', { name: 'done Sketch the onboarding flow' }).click();
  await expect(chosen).toHaveText('nothing in particular');
  const note = page.getByRole('dialog').getByRole('status');
  await expect(note).toHaveText(
    '“Sketch the onboarding flow” is already done, so nothing is picked now',
  );
  await picker.selectOption({ label: 'Write the blog intro' });
  await expect(note).toBeEmpty();
  await second.getByRole('button', { name: 'remove Write the blog intro' }).click();
  await expect(note).toHaveText('“Write the blog intro” is gone, so nothing is picked now');
  await page.keyboard.press('Escape');

  // Sent back to the backlog, it's no longer the one being worked on.
  await page.getByRole('button', { name: 'start Reply to Mia' }).click();
  // The flying copy of the card has the same buttons.
  await page.locator('#root').getByRole('button', { name: 'back Reply to Mia' }).click();
  await open();
  await expect(chosen).toHaveText('nothing in particular');
  await expect(note).toBeEmpty();
});

test('a new figure goes on the shelf and the break starts, all from the reveal', async ({
  page,
}) => {
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 60_000);
  const dialog = page.getByRole('dialog', { name: 'blind box' });
  const button = (name) => dialog.getByRole('button', { name });
  await page.getByRole('button', { name: 'start session' }).click();
  await page.getByRole('button', { name: /pomodoro/ }).click();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(11_000);
  await page.getByRole('button', { name: 'unbox now' }).click();
  await dialog
    .getByTitle(/^open a/)
    .last()
    .click();
  await page.clock.runFor(3_000);
  const figure = await dialog.getByRole('heading').innerText();

  await button('see my collection').click();
  const collection = page.getByRole('dialog', { name: 'my collection' });
  const mine = collection.getByRole('button', { name: figure });
  await expect(mine).toBeInViewport({ ratio: 1 });
  await expect(mine).toBeFocused();
  await page.keyboard.press('Escape');

  await button('add to my shelf').click();
  await expect(button('✓ on my shelf')).toBeVisible();
  expect((await readSave(page)).displayed).toHaveLength(3);

  // The starter box is still waiting, but the break comes first.
  await expect(button('open another (×1)')).toBeVisible();
  await button('take a 5 min break').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'session timer' })).toContainText('break · relax');

  // The next box starts closed, not on the last figure.
  await page.getByRole('button', { name: /^open your blind boxes/ }).click();
  await expect(dialog.getByRole('heading')).toHaveText('your blind box is here!');
});

test('picking another figure of a set moves the keyboard to it', async ({ page }) => {
  await page.locator('section').getByRole('button', { name: 'Genesis' }).click();
  await page
    .getByRole('dialog', { name: 'Genesis' })
    .getByRole('button', { name: 'Spring Wisteria' })
    .click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Spring Wisteria', level: 1 }),
  ).toBeFocused();
});

// Playwright can tap, but not hold or swipe.
async function finger(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, touchPoints, timestamp) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp });
  return {
    down: (x, y) => send('touchStart', [{ x, y }]),
    move: (x, y) => send('touchMove', [{ x, y }]),
    up: () => send('touchEnd', []),
    // Takes a tenth of a second by the browser's clock, however slow the machine is.
    flick: async (x, y, distance) => {
      const now = Date.now() / 1000;
      await send('touchStart', [{ x, y }], now);
      await send('touchMove', [{ x, y: y + distance / 2 }], now + 0.05);
      await send('touchMove', [{ x, y: y + distance }], now + 0.1);
      await send('touchEnd', [], now + 0.1);
    },
  };
}

const settled = (dialog) =>
  dialog.evaluate((element) =>
    Promise.all(element.getAnimations({ subtree: true }).map(({ finished }) => finished)),
  );

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });

  test('each list is one tap away, and a full shelf stays one row', async ({ page }) => {
    const figures = ['ny-secret', 'ny-genesis', 'nfl-home', 'nas-wishing', 'ny-wisteria'];
    await page.evaluate((ids) => {
      const save = JSON.parse(localStorage.getItem('focus-friends-state'));
      delete save.boxes;
      save.collection = Object.fromEntries(ids.map((id) => [id, 1]));
      save.displayed = ids;
      localStorage.setItem('focus-friends-state', JSON.stringify(save));
    }, figures);
    await page.reload();

    const lists = page.getByRole('navigation', { name: 'task lists' });
    await expect(lists.getByRole('button')).toHaveText([/backlog 2/, /in progress 2/, /done 1/]);
    const done = page.getByRole('heading', { name: 'done' });
    await expect(done).not.toBeInViewport();
    await lists.getByRole('button', { name: 'done 1' }).tap();
    await expect(done).toBeInViewport({ ratio: 1 });
    await expect(done).toBeFocused();

    const items = page
      .locator('section')
      .filter({ hasText: 'my shelf' })
      .getByRole('button')
      .filter({ has: page.locator('img') });
    await expect(items).toHaveCount(5);
    const tops = await items.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);
    expect((await items.first().boundingBox()).x).toBeGreaterThanOrEqual(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

    // A hold picks a figure up; a swipe scrolls the shelf and moves nothing.
    const touch = await finger(page);
    const middle = async (item) => {
      const { x, y, width, height } = await item.boundingBox();
      return [x + width / 2, y + height / 2];
    };
    const drag = async (hold) => {
      const [x, y] = await middle(items.nth(2));
      await touch.down(x, y);
      await page.waitForTimeout(hold);
      for (let step = 1; step <= 12; step++) await touch.move(x - step * 12, y);
      if (hold) {
        // The five on the shelf and the one in the air, which stays the same size.
        const images = page.locator('section').filter({ hasText: 'my shelf' }).locator('img');
        await expect(images).toHaveCount(6);
        const widths = await images.evaluateAll((all) => all.map((img) => img.offsetWidth));
        expect(new Set(widths).size).toBe(1);
      }
      await touch.up();
    };
    const row = items.first().locator('..');
    // The hold comes first. After a swipe the shelf coasts, and a scripted jump back to the start
    // doesn't always stop that, as a finger does.
    await drag(400);
    await expect.poll(async () => (await readSave(page)).displayed).not.toEqual(figures);
    const { displayed } = await readSave(page);
    expect(displayed.toSorted()).toEqual(figures.toSorted());
    await row.evaluate((element) => (element.scrollLeft = 0));
    await drag(0);
    await expect.poll(() => row.evaluate((element) => element.scrollLeft)).toBeGreaterThan(20);
    expect((await readSave(page)).displayed).toEqual(displayed);
  });

  test('the close button stays in reach and covers nothing', async ({ page }) => {
    await page.getByRole('button', { name: 'start session' }).tap();
    const dialog = page.getByRole('dialog');
    const presets = dialog.getByRole('button', { name: /^\d+ min$/ });
    await expect(presets).toHaveCount(4);
    const tops = await presets.evaluateAll((all) => all.map((e) => e.getBoundingClientRect().top));
    expect(new Set(tops).size).toBe(1);

    for (const opener of [null, /view my collection/]) {
      if (opener) await page.getByRole('button', { name: opener }).tap();
      const close = dialog.getByRole('button', { name: 'close' });
      await settled(dialog);
      const top = (await close.boundingBox()).y;
      await dialog.locator('.ff-scroll').evaluate((element) => (element.scrollTop = 240));
      await expect(close).toBeInViewport({ ratio: 1 });
      expect((await close.boundingBox()).y).toBeCloseTo(top, 0);
      // What scrolls past is under the heading, all the way across.
      const covered = await close.evaluate((element) => {
        const heading = element.parentElement;
        const { left, right, top: y, height } = heading.getBoundingClientRect();
        return [left + 4, right - 4].every((x) =>
          heading.contains(document.elementFromPoint(x, y + height - 4)),
        );
      });
      expect(covered).toBe(true);
      await close.tap();
      await expect(dialog).toHaveCount(0);
    }
  });

  test('holding a box shows who could be inside, and only a tap opens it', async ({ page }) => {
    await page.getByRole('button', { name: /^open your blind boxes/ }).tap();
    const dialog = page.getByRole('dialog');
    await settled(dialog);
    const boxes = dialog.getByTitle(/^open a/);
    const box = boxes.first();
    const inside = page.getByText('who could be inside');
    await expect(page.getByText("hold a box to see who's inside")).toBeVisible();

    const { x, y, width, height } = await box.boundingBox();
    expect((await boxes.nth(1).boundingBox()).y).toBe(y); // side by side

    const touch = await finger(page);
    await touch.down(x + width / 2, y + height / 3);
    await expect(inside).toBeVisible();
    await touch.up();
    // Browsers imitate a mouse when a finger lifts, and that mouse can leave the box again.
    await page.waitForTimeout(300);
    await box.dispatchEvent('mouseout');
    await expect(inside).toBeVisible();

    await box.tap();
    await expect(page.getByText('hold tight…')).toBeVisible();
  });

  test('a held task moves with the finger, and a swipe scrolls the board', async ({ page }) => {
    const touch = await finger(page);
    const board = page.locator('main');
    const task = card(page, 'Sketch the onboarding flow');
    const swipe = async (hold, dy) => {
      const { x, y } = await task.boundingBox();
      await touch.down(x + 90, y + 20);
      await page.waitForTimeout(hold);
      for (let step = 1; step <= 15; step++) {
        await touch.move(x + 90, y + 20 + (dy * step) / 15);
        await page.waitForTimeout(16);
      }
      await touch.up();
    };
    const cards = board.getByRole('group');
    const order = () => cards.evaluateAll((all) => all.map((element) => element.ariaLabel));
    await expect(task).toBeVisible();
    const before = await order();

    await swipe(0, -100);
    await expect.poll(() => board.evaluate((element) => element.scrollTop)).toBeGreaterThan(20);
    expect(await order()).toEqual(before);

    await page.reload();
    await swipe(400, 120);
    await expect.poll(order).not.toEqual(before);
    expect(new Set(await order())).toEqual(new Set(before));
    expect(await page.evaluate(() => getSelection().toString())).toBe('');
  });

  test('every button is easy to tap, and none keeps a hover look', async ({ page }) => {
    // Taps up to 21px from a button's middle reach it, unless it's scrolled out of sight.
    const check = async (scope, where) => {
      const missed = await scope.evaluate((root) =>
        [...root.querySelectorAll('button')]
          .filter((button) => button.checkVisibility() && !button.disabled)
          .flatMap((button) => {
            button.scrollIntoView({ block: 'center', behavior: 'instant' });
            const { left, top, width, height } = button.getBoundingClientRect();
            const [x, y] = [left + width / 2, top + height / 2];
            return [
              [0, -21],
              [0, 21],
              [-21, 0],
              [21, 0],
            ]
              .filter(([dx, dy]) => {
                const hit = document.elementFromPoint(x + dx, y + dy);
                return hit?.closest('button') !== button;
              })
              .map(([dx, dy]) => `${button.ariaLabel ?? button.innerText} at ${dx}, ${dy}`);
          }),
      );
      expect(missed, where).toEqual([]);
    };
    const dialog = page.getByRole('dialog');
    await check(page.locator('body'), 'the page');
    for (const name of [
      'start session',
      'add a task',
      /^open your blind boxes/,
      'focus history',
      /view my collection/,
      'Genesis',
    ]) {
      await page.getByRole('button', { name }).tap();
      await settled(dialog);
      await check(dialog, String(name));
      if (name === 'start session') {
        await dialog.getByRole('button', { name: /pomodoro/ }).tap();
        await check(dialog, 'pomodoro');
      }
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0);
    }

    const sticky = await page.evaluate(() => {
      const hovers = (rules) =>
        [...rules].flatMap((rule) => {
          if (rule.media && !matchMedia(rule.media.mediaText).matches) return [];
          return [
            ...(rule.selectorText?.includes(':hover') ? [rule.cssText] : []),
            ...hovers(rule.cssRules ?? []),
          ];
        });
      return [...document.styleSheets].flatMap((sheet) => hovers(sheet.cssRules));
    });
    expect(sticky).toEqual([]);
  });

  test('windows sit at the bottom, and a swipe down closes them', async ({ page }) => {
    const touch = await finger(page);
    const dialog = page.getByRole('dialog');
    const pull = async (from, distance) => {
      await touch.down(195, from);
      for (let step = 1; step <= 10; step++) {
        await touch.move(195, from + (distance * step) / 10);
        await page.waitForTimeout(16);
      }
      await touch.up();
    };
    for (const name of [
      'start session',
      'add a task',
      /^open your blind boxes/,
      'focus history',
      /view my collection/,
      'Genesis',
    ]) {
      const opener = page.getByRole('button', { name });
      await opener.tap();
      await settled(dialog);
      const card = dialog.locator('> div');
      const { x, y, width, height } = await card.boundingBox();
      expect([x, width, y + height], String(name)).toEqual([0, 390, 700]);

      await pull(y + 12, 40);
      await settled(dialog);
      expect((await card.boundingBox()).y, String(name)).toBe(y);

      // Either a long pull or a quick flick.
      if (name === 'add a task') await touch.flick(195, y + 12, 100);
      else await pull(y + 12, 200);
      await expect(dialog, String(name)).toHaveCount(0);
      await expect(opener).toBeFocused();
      // Chrome sometimes ignores a tap that comes 0.3 seconds after a swipe.
      await page.waitForTimeout(1000);
    }
  });

  test('content scrolls without closing the window, and the welcome stays', async ({ page }) => {
    const touch = await finger(page);
    const dialog = page.getByRole('dialog');
    const swipeDown = async (y) => {
      await touch.down(195, y);
      for (let step = 1; step <= 10; step++) await touch.move(195, y + step * 25);
      await touch.up();
      await page.waitForTimeout(400);
    };
    await page.getByRole('button', { name: /view my collection/ }).tap();
    await settled(dialog);
    await swipeDown(400);
    await expect(dialog).toBeVisible();

    await page.evaluate(() => localStorage.removeItem('focus-friends-user-name'));
    await page.reload();
    await settled(dialog);
    await swipeDown((await dialog.locator('> div').boundingBox()).y + 12);
    await expect(dialog).toBeVisible();
  });

  test('a window stays above the keyboard', async ({ page }) => {
    await page.getByRole('button', { name: 'add a task' }).tap();
    const dialog = page.getByRole('dialog');
    await settled(dialog);
    const bottom = async (element) => {
      const { y, height } = await element.boundingBox();
      return y + height;
    };
    const keyboard = (height) =>
      page.evaluate((covered) => {
        Object.defineProperty(visualViewport, 'height', {
          configurable: true,
          value: innerHeight - covered,
        });
        visualViewport.dispatchEvent(new Event('resize'));
      }, height);
    await keyboard(290);
    // Too tall for what's left, so it scrolls. The keyboard would start at 410.
    expect(await bottom(page.getByLabel('a note or two (optional)'))).toBeLessThan(410);
    await dialog.evaluate((element) => (element.scrollTop = element.scrollHeight));
    expect(await bottom(page.getByRole('button', { name: 'add it' }))).toBeLessThan(410);
    await keyboard(0);
    expect(await bottom(dialog.locator('> div'))).toBe(700);
  });

  test('the screen stays on while the timer runs', async ({ page }) => {
    await page.evaluate(() => {
      window.awake = 0;
      navigator.wakeLock.request = async () => {
        window.awake++;
        return { release: async () => void window.awake-- };
      };
    });
    const awake = () => page.evaluate(() => window.awake);
    await page.getByRole('button', { name: 'start session' }).tap();
    expect(await awake()).toBe(0);
    await page.getByRole('button', { name: /^start · / }).tap();
    await expect.poll(awake).toBe(1);
    await page.getByRole('button', { name: 'pause' }).tap();
    await expect.poll(awake).toBe(0);
  });
});

test('damaged saved settings fall back to the defaults and keep the rest', async ({ page }) => {
  const before = await readSave(page);
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    localStorage.setItem(
      'focus-friends-state',
      JSON.stringify({
        ...save,
        displayed: [7, null, 'ny-wisteria'],
        pomoWork: 40,
        sessionMode: 5,
        sound: 'yes',
        timerMins: null,
      }),
    );
  });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'my shelf' })).toBeVisible();
  const { sessionMode, sound, timerMins } = before;
  await expect
    .poll(() => readSave(page))
    .toMatchObject({ displayed: ['ny-wisteria'], pomoWork: 40, sessionMode, sound, timerMins });
});

test('a box can’t be closed while it shakes, so one opening never uses two', async ({ page }) => {
  await page.evaluate(() => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    save.boxes = [1, 2].map((id) => ({ id: `waiting-${id}`, color: 0, figure: null }));
    localStorage.setItem('focus-friends-state', JSON.stringify(save));
  });
  await page.reload();
  await page.getByRole('button', { name: /open your blind boxes/ }).click();
  const box = page.getByRole('dialog', { name: 'blind box' });
  await box
    .getByTitle(/^open a .* box$/)
    .first()
    .click();
  await expect(box.getByText('hold tight…')).toBeVisible();
  await expect(box.getByRole('button', { name: 'close' })).toBeHidden();
  await expect(box.getByRole('button', { name: /open another/ })).toBeVisible();
  await box.getByRole('button', { name: 'close' }).click();
  await expect(box).toBeHidden();
  expect((await readSave(page)).pending).toHaveLength(1);
});
