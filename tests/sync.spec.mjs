import { devices as models, expect, test } from '@playwright/test';
import { expectAccessible } from './axe.mjs';

const password = 'synthetic-password-123';
const newEmail = (label) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
const card = (page, title) => page.getByRole('listitem').filter({ hasText: title }).first();
const task = (page, title) => page.getByText(title, { exact: true });

const devices = [];
async function signOut(page) {
  await page.getByRole('button', { name: 'your account' }).click();
  await page.getByRole('button', { name: 'sign out' }).click();
}

test.afterEach(() => Promise.all(devices.splice(0).map((context) => context.close())));

async function openDevice(browser, save, options) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    reducedMotion: 'reduce',
    ...options,
  });
  devices.push(context);
  const page = await context.newPage();
  if (save) {
    await page.goto('/privacy');
    await page.evaluate((state) => {
      localStorage.setItem('focus-friends-state', JSON.stringify(state));
    }, save);
  }
  await page.goto('/');
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  return page;
}

// Stands in for Google's page: signs the browser in, then returns to the app the way Google does.
async function signIn(page, email, action = 'sign-in') {
  await page.context().route('https://accounts.google.com/**', async (route) => {
    const google = new URL(route.request().url());
    const { origin } = new URL(page.url());
    expect(google.searchParams.get('client_id')).toBe('test-client-id');
    expect(google.searchParams.get('redirect_uri')).toBe(`${origin}/api/auth/callback/google`);
    const response = await page.request.post(`/api/auth/${action}/email`, {
      headers: { origin },
      data: { email, name: 'Test', password },
    });
    expect(response.ok()).toBe(true);
    await returnFromGoogle(route, origin);
  });
  const popup = page.waitForEvent('popup');
  await googleButton(page).click();
  await popup;
  // The pop-up loads the whole app again before it reports back, which is slow on a busy machine.
  await expect(page.getByText('☁ synced')).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.context().pages().length).toBe(1);
}

const googleButton = (page) => page.getByRole('button', { name: 'Continue with Google' });
const returnFromGoogle = (route, origin, result = '') =>
  route.fulfill({
    contentType: 'text/html',
    body: `<script>location.replace('${origin}/?google-sign-in${result}')</script>`,
  });

const signUp = (page, email) => signIn(page, email, 'sign-up');

async function addTask(page, title) {
  await page.getByTitle('add a task').first().click();
  await page.getByLabel('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await expect(task(page, title)).toBeVisible();
}

async function drag(page, title, ontoTitle) {
  const source = await task(page, title).boundingBox();
  const target = await task(page, ontoTitle).boundingBox();
  await page.mouse.move(source.x + 10, source.y + 10);
  await page.mouse.down();
  await page.mouse.move(source.x + 35, source.y + 20, { steps: 5 });
  await page.mouse.move(target.x + 10, target.y + 10, { steps: 25 });
  await page.mouse.up();
}

// Speaks the Fate protocol with the page's own session cookie, the way the app does.
async function fate(page, operation) {
  const response = await page.request.post('/fate', {
    headers: { origin: new URL(page.url()).origin },
    data: {
      version: 4,
      operations: [{ id: '1', select: ['guestImports', 'revision', 'tasks'], ...operation }],
    },
  });
  return (await response.json()).results[0];
}

const savedBoard = async (page) => (await fate(page, { kind: 'query', name: 'board' })).data;
const savedTitles = async (page) => (await savedBoard(page)).tasks.map(({ title }) => title);

test('two signed-in devices share creates, moves and deletes', async ({ browser }) => {
  const email = newEmail('devices');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await expect(laptop.getByTitle('remove')).toHaveCount(0);
  await addTask(laptop, 'Shared errand');
  await addTask(laptop, 'Second errand');

  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(task(phone, 'Shared errand')).toBeVisible();
  await card(phone, 'Shared errand')
    .getByRole('button', { name: /^start / })
    .click();
  await expect(card(phone, 'Shared errand').getByRole('button', { name: /^done / })).toBeVisible();

  await expect(card(laptop, 'Shared errand').getByRole('button', { name: /^done / })).toBeVisible();

  await drag(laptop, 'Second errand', 'Shared errand');
  await expect(card(laptop, 'Second errand').getByRole('button', { name: /^back / })).toBeVisible();
  await expect.poll(() => savedTitles(laptop)).toEqual(['Second errand', 'Shared errand']);
  await expect(phone.getByText(/errand$/)).toHaveText(['Second errand', 'Shared errand']);
  await expect(card(phone, 'Second errand').getByRole('button', { name: /^back / })).toBeVisible();

  await card(phone, 'Shared errand').getByTitle('remove').click();
  await expect(task(phone, 'Shared errand')).toHaveCount(0);
  await expect(task(laptop, 'Shared errand')).toHaveCount(0);
  await expect(task(laptop, 'Second errand')).toBeVisible();
});

test('edits from a device with an out-of-date board combine with newer ones', async ({
  browser,
}) => {
  const email = newEmail('stale');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await addTask(laptop, 'Shared errand');
  await addTask(laptop, 'Deleted errand');
  const phone = await openDevice(browser);
  // Without live updates the phone keeps showing the board it loaded.
  await phone.route('**/fate-live**', (route) => route.abort());
  await signIn(phone, email);
  await expect(task(phone, 'Deleted errand')).toBeVisible();

  await addTask(laptop, 'Laptop change');
  await card(laptop, 'Deleted errand').getByTitle('remove').click();
  await expect.poll(() => savedTitles(laptop)).toEqual(['Shared errand', 'Laptop change']);
  // A change to a task another device deleted does nothing.
  await card(phone, 'Deleted errand')
    .getByRole('button', { name: /^start / })
    .click();
  await addTask(phone, 'Phone change');
  await card(phone, 'Shared errand')
    .getByRole('button', { name: /^start / })
    .click();

  const titles = ['Shared errand', 'Laptop change', 'Phone change'];
  await expect.poll(() => savedTitles(phone)).toEqual(titles);
  await expect(task(phone, 'Laptop change')).toBeVisible();
  await expect(task(phone, 'Deleted errand')).toHaveCount(0);
  await expect
    .poll(async () => (await savedBoard(phone)).tasks.map(({ status }) => status))
    .toEqual(['progress', 'backlog', 'backlog']);
  const board = await savedBoard(phone);
  await expect(task(laptop, 'Phone change')).toBeVisible();

  // Tabs open since before edits were saved one by one still save the whole board.
  const stale = await fate(phone, {
    kind: 'mutation',
    name: 'board.replaceTasks',
    input: { id: board.id, revision: board.revision - 1, tasks: [] },
  });
  expect(stale.error.message).toContain('changed on another device');
  expect(await savedTitles(phone)).toEqual(titles);
});

test('quick changes on one device all save, in order, while earlier ones are in flight', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('quick'));
  await addTask(page, 'First quick');
  await addTask(page, 'Second quick');
  await addTask(page, 'Third quick');

  // The first write is slowest, so writes sent concurrently would reach the server out of order.
  const delays = [900, 100, 100, 100];
  await page.route('**/fate', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, delays.shift() ?? 100));
    await route.continue();
  });
  for (const title of ['First quick', 'Second quick', 'Third quick']) {
    await card(page, title)
      .getByRole('button', { name: /^start / })
      .click();
  }
  await card(page, 'Second quick').getByTitle('remove').click();
  await expect(page.getByRole('button', { name: /^done / })).toHaveCount(2);
  await page.unrouteAll({ behavior: 'wait' });

  await expect
    .poll(async () =>
      (await savedBoard(page)).tasks.map(({ status, title }) => ({ status, title })),
    )
    .toEqual([
      { title: 'First quick', status: 'progress' },
      { title: 'Third quick', status: 'progress' },
    ]);
  await expect(page.getByText(/changed on another device|Couldn't reach/)).toHaveCount(0);
});

test('a board that fails to load keeps the app usable and can be retried', async ({ browser }) => {
  const email = newEmail('offline');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await addTask(laptop, 'Survives an outage');
  await expect.poll(() => savedTitles(laptop)).toEqual(['Survives an outage']);

  // This browser has no saved copy of the board to fall back on.
  const page = await openDevice(browser);
  await page.context().route('**/fate', (route) => route.abort());
  await signIn(page, email);
  await expect(page.getByText("Couldn't load your synced board.")).toBeVisible();
  await expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();

  await page.context().unroute('**/fate');
  await page.getByRole('button', { name: 'try again' }).click();
  await expect(task(page, 'Survives an outage')).toBeVisible();
});

test('changes made while the server can’t be reached survive a reload and sync later, once', async ({
  browser,
}) => {
  const email = newEmail('queue');
  const page = await openDevice(browser);
  await signUp(page, email);
  await addTask(page, 'Move me');
  await addTask(page, 'Remove me');
  await expect.poll(() => savedTitles(page)).toEqual(['Move me', 'Remove me']);
  const other = await openDevice(browser);
  await signIn(other, email);
  await expect(task(other, 'Remove me')).toBeVisible();

  await page.context().setOffline(true);
  await card(page, 'Move me')
    .getByRole('button', { name: /^start / })
    .click();
  await card(page, 'Remove me').getByTitle('remove').click();
  await addTask(page, 'Added offline');
  await expect(page.getByText('3 changes waiting to sync')).toBeVisible();
  await addTask(other, 'Added elsewhere');
  await expect.poll(() => savedTitles(other)).toEqual(['Move me', 'Remove me', 'Added elsewhere']);

  // The page loads, but the server still can't take any changes, and one answer gets lost.
  await page.context().route('**/fate', (route) => route.abort());
  await page.context().setOffline(false);
  await page.reload();
  await expect(card(page, 'Move me').getByRole('button', { name: /^back / })).toBeVisible();
  await expect(task(page, 'Added offline')).toBeVisible();
  await expect(task(page, 'Remove me')).toHaveCount(0);
  await expect(page.getByText(/changes waiting to sync/)).toBeVisible();
  let lost = 0;
  await page.context().unroute('**/fate');
  await page.context().route('**/fate', async (route) => {
    if (lost || !route.request().postData()?.includes('Added offline')) return route.continue();
    lost++;
    await route.fetch();
    await route.abort();
  });

  const titles = ['Move me', 'Added elsewhere', 'Added offline'];
  await expect.poll(() => savedTitles(other), { timeout: 20_000 }).toEqual(titles);
  await expect(page.getByText('☁ synced')).toBeVisible({ timeout: 20_000 });
  expect(lost).toBe(1);
  expect(await savedTitles(other)).toEqual(titles);
  for (const device of [page, other]) {
    await expect(task(device, 'Added elsewhere')).toBeVisible();
    await expect(task(device, 'Added offline')).toHaveCount(1);
    await expect(task(device, 'Remove me')).toHaveCount(0);
    await expect(card(device, 'Move me').getByRole('button', { name: /^back / })).toBeVisible();
  }
});

test('changes not sent before signing out wait for the same person', async ({ browser }) => {
  const email = newEmail('left');
  const page = await openDevice(browser);
  await signUp(page, email);
  await addTask(page, 'Saved errand');
  await expect.poll(() => savedTitles(page)).toEqual(['Saved errand']);
  await page.context().route('**/fate', (route) => route.abort());
  await addTask(page, 'Unsent errand');
  await expect(page.getByText('1 change waiting to sync')).toBeVisible();
  await signOut(page);
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Unsent errand')).toHaveCount(0);
  // The change stays in the queue, and not where the app's first paint looks.
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toMatch(
    /(Saved|Unsent) errand/,
  );
  await page.context().unroute('**/fate');

  await signUp(page, newEmail('someone-else'));
  await addTask(page, 'Someone else’s errand');
  await expect.poll(() => savedTitles(page)).toEqual(['Someone else’s errand']);
  await signOut(page);
  await expect(googleButton(page)).toBeVisible();

  await signIn(page, email);
  await expect(task(page, 'Unsent errand')).toBeVisible();
  await expect.poll(() => savedTitles(page)).toEqual(['Saved errand', 'Unsent errand']);
});

test('a device that loses its live connection catches up when it reconnects', async ({
  browser,
}) => {
  const email = newEmail('reconnect');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  const phone = await openDevice(browser);
  await signIn(phone, email);
  await addTask(laptop, 'Before the tunnel');
  await expect(task(phone, 'Before the tunnel')).toBeVisible();

  await phone.context().setOffline(true);
  await addTask(laptop, 'In the tunnel');
  await expect.poll(() => savedTitles(laptop)).toEqual(['Before the tunnel', 'In the tunnel']);
  await expect(task(phone, 'In the tunnel')).toHaveCount(0);
  await phone.context().setOffline(false);
  await expect(task(phone, 'In the tunnel')).toBeVisible({ timeout: 15_000 });
});

test('separate accounts never see or change each other’s boards', async ({ browser }) => {
  const owner = await openDevice(browser);
  await signUp(owner, newEmail('owner'));
  await addTask(owner, 'Owner secret');
  const ownerBoard = await savedBoard(owner);

  const other = await openDevice(browser);
  await signUp(other, newEmail('other'));
  await expect(other.getByTitle('remove')).toHaveCount(0);
  expect(await savedTitles(other)).toEqual([]);

  const byId = await fate(other, { kind: 'byId', type: 'TaskBoard', ids: [ownerBoard.id] });
  expect(byId.data).toEqual([]);
  const write = await fate(other, {
    kind: 'mutation',
    name: 'board.replaceTasks',
    input: { id: ownerBoard.id, revision: ownerBoard.revision, tasks: [] },
  });
  expect(write.error.code).toBe('FORBIDDEN');

  const subscribe = (page, id) =>
    page.evaluate(async (topic) => {
      const connectionId = crypto.randomUUID();
      const stream = new EventSource(`/fate-live?connectionId=${connectionId}`);
      await new Promise((resolve) => stream.addEventListener('open', resolve));
      const response = await fetch('/fate-live', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          connectionId,
          operations: [{ id: 'test', kind: 'subscribe', topic }],
        }),
      });
      stream.close();
      return JSON.stringify(await response.json());
    }, `entity:TaskBoard:${id}`);
  expect(await subscribe(owner, ownerBoard.id)).not.toContain('FORBIDDEN');
  expect(await subscribe(other, ownerBoard.id)).toContain('FORBIDDEN');

  const signedOut = await openDevice(browser);
  expect((await fate(signedOut, { kind: 'query', name: 'board' })).error.code).toBe('UNAUTHORIZED');
  expect(await savedTitles(owner)).toEqual(['Owner secret']);
});

test('signing in keeps the running timer, and signing out returns to the guest board', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await addTask(page, 'Guest chore');
  await page.clock.install();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();

  await signUp(page, newEmail('timer'));
  await expect(task(page, 'Guest chore')).toHaveCount(0);
  await page.clock.runFor(11_000);
  await expect(page.getByText('nice work!')).toBeVisible();
  await page.getByRole('button', { name: 'save it for later' }).click();

  await signOut(page);
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Guest chore')).toBeVisible();
  await expect(task(page, 'Sketch the onboarding flow')).toBeVisible();
  const pending = await page.evaluate(
    () => JSON.parse(localStorage.getItem('focus-friends-state')).pending.length,
  );
  expect(pending).toBeGreaterThan(0);
});

test('importing a guest board appends it once, however often it is retried', async ({
  browser,
}) => {
  const email = newEmail('import');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await addTask(laptop, 'Already synced');

  const guestTasks = [
    { id: 1, title: 'Guest one', desc: '', status: 'backlog' },
    { id: 2, title: 'Guest two', desc: 'from the phone', status: 'done' },
  ];
  const phone = await openDevice(browser, undefined, {
    hasTouch: true,
    userAgent: models['iPhone 15'].userAgent,
  });
  await phone.evaluate((tasks) => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    localStorage.setItem('focus-friends-state', JSON.stringify({ ...save, tasks }));
  }, guestTasks);
  await phone.reload();
  await signIn(phone, email);

  const offer = phone.getByRole('button', { name: 'bring over 2 tasks from this phone' });
  await offer.click();
  await expect(offer).toHaveCount(0);
  await expect(task(phone, 'Guest two')).toBeVisible();
  const imported = ['Already synced', 'Guest one', 'Guest two'];
  expect(await savedTitles(phone)).toEqual(imported);

  const importId = await phone.evaluate(() => localStorage.getItem('focus-friends-guest-board'));
  const importGuest = (id) =>
    fate(phone, {
      kind: 'mutation',
      name: 'board.importGuest',
      input: { importId: id, tasks: guestTasks },
    });
  const retry = await importGuest(importId);
  expect(retry.data.tasks.map(({ title }) => title)).toEqual(imported);

  const anotherBrowser = crypto.randomUUID();
  await Promise.all([importGuest(anotherBrowser), importGuest(anotherBrowser)]);
  const board = await savedBoard(phone);
  expect(board.tasks.map(({ title }) => title)).toEqual([...imported, 'Guest one', 'Guest two']);
  expect(new Set(board.tasks.map(({ id }) => id)).size).toBe(board.tasks.length);

  await phone.reload();
  await expect(task(phone, 'Already synced')).toBeVisible();
  await expect(offer).toHaveCount(0);
  await laptop.reload();
  await expect(laptop.getByText(/^Guest (one|two)$/)).toHaveCount(4);

  await signOut(phone);
  await expect(phone.getByText(/^Guest (one|two)$/)).toHaveText(['Guest one', 'Guest two']);
  await expect(task(phone, 'Already synced')).toHaveCount(0);
});

test('cancelling Google sign-in keeps the guest board and says what happened', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await page
    .context()
    .route('https://accounts.google.com/**', (route) =>
      returnFromGoogle(route, new URL(page.url()).origin, '&error=access_denied'),
    );
  await googleButton(page).click();
  await expect(page.getByRole('alert')).toHaveText(/Google sign-in didn't finish/);
  await expect.poll(() => page.context().pages().length).toBe(1);
  await expect(task(page, 'Sketch the onboarding flow')).toBeVisible();
});

test('a browser that blocks popups signs in on the same page', async ({ browser }) => {
  const page = await openDevice(browser);
  await page.evaluate(() => (window.open = () => null));
  const { origin } = new URL(page.url());
  const email = newEmail('redirect');
  await page.context().route('https://accounts.google.com/**', async (route) => {
    await page.request.post('/api/auth/sign-up/email', {
      headers: { origin },
      data: { email, name: 'Test', password },
    });
    await returnFromGoogle(route, origin);
  });
  await googleButton(page).click();
  await expect(page.getByText('☁ synced')).toBeVisible();
  expect(page.url()).toBe(`${origin}/`);
});

test('an iPhone Home Screen app signs in on the same page', async ({ browser }) => {
  const page = await openDevice(browser);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'standalone', { value: true });
    window.open = () => {
      throw new Error('a Home Screen app has no popups');
    };
  });
  await page.reload();
  const { origin } = new URL(page.url());
  const email = newEmail('home-screen');
  await page.context().route('https://accounts.google.com/**', async (route) => {
    await page.request.post('/api/auth/sign-up/email', {
      headers: { origin },
      data: { email, name: 'Test', password },
    });
    await returnFromGoogle(route, origin);
  });
  await googleButton(page).click();
  await expect(page.getByText('☁ synced')).toBeVisible();
  expect(page.url()).toBe(`${origin}/`);
});

test('deleting an account removes its board and keeps the guest board', async ({ browser }) => {
  const email = newEmail('delete');
  const page = await openDevice(browser);
  await signUp(page, email);
  await addTask(page, 'Gone for good');
  await expect.poll(() => savedTitles(page)).toEqual(['Gone for good']);

  await page.getByRole('button', { name: 'your account' }).click();
  await page.getByRole('button', { name: 'delete account' }).click();
  await page.getByRole('button', { name: 'keep it' }).click();
  await expect(task(page, 'Gone for good')).toBeVisible();

  await page.getByRole('button', { name: 'your account' }).click();
  await page.getByRole('button', { name: 'delete account' }).click();
  await page.getByRole('button', { name: 'delete for good' }).click();
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Sketch the onboarding flow')).toBeVisible();
  expect((await fate(page, { kind: 'query', name: 'board' })).error.code).toBe('UNAUTHORIZED');

  expect(await savedCollection(page)).toBe(401);

  // The same address starts over with an empty board and this browser's own figures.
  await signUp(page, email);
  expect(await savedTitles(page)).toEqual([]);
  await expect.poll(async () => (await savedCollection(page)).figures).toEqual(starters);
});

// What the account has saved, as counts, the way the app shows it.
async function savedCollection(page) {
  const response = await page.request.post('/api/collection', { data: { boxes: [] } });
  if (!response.ok()) return response.status();
  const { boxes, displayed } = await response.json();
  const figures = {};
  for (const { figure } of boxes) if (figure) figures[figure] = (figures[figure] ?? 0) + 1;
  return { displayed, figures, waiting: boxes.filter(({ figure }) => !figure).length };
}
const shelfFigures = (page) =>
  page.locator('section').filter({ hasText: 'my shelf' }).locator('button:has(img)');
// Without the count under a figure someone has more than one of.
const shelfNames = async (page) =>
  (await shelfFigures(page).allInnerTexts()).map((text) => text.split('\n')[0]);
const comeBack = (page) => page.evaluate(() => window.dispatchEvent(new Event('focus')));
const starters = { 'ny-genesis': 1, 'ny-wisteria': 1 };

test('signing in on two devices keeps every figure from both, once', async ({ browser }) => {
  const email = newEmail('figures');
  // Saves from before boxes had ids.
  const first = await openDevice(browser, {
    collection: { ...starters, 'ny-secret': 2 },
    displayed: ['ny-secret'],
    pending: [1],
  });
  const second = await openDevice(browser, {
    collection: { ...starters, 'ny-bamboo': 1, 'ny-secret': 1 },
    displayed: ['ny-bamboo'],
    pending: [3, 4],
  });
  await signUp(first, email);
  await expect
    .poll(() => savedCollection(first))
    .toEqual({
      displayed: ['ny-secret'],
      figures: { ...starters, 'ny-secret': 2 },
      waiting: 1,
    });
  await signIn(second, email);
  const everything = {
    displayed: ['ny-secret'],
    figures: { ...starters, 'ny-secret': 3, 'ny-bamboo': 1 },
    waiting: 3,
  };
  await expect.poll(() => savedCollection(first)).toEqual(everything);
  await expect.poll(() => shelfNames(second)).toEqual(['Walking Into Spring']);

  // Loading and signing in again adds nothing.
  await second.reload();
  await signOut(second);
  await expect.poll(() => shelfNames(second)).toEqual(['Bamboo After Rain']);
  await signIn(second, email);
  await expect.poll(() => shelfNames(second)).toEqual(['Walking Into Spring']);
  expect(await savedCollection(second)).toEqual(everything);
});

test('a box opened on one device is opened on the other, and the shelf follows', async ({
  browser,
}) => {
  const email = newEmail('open-box');
  const first = await openDevice(browser);
  await signUp(first, email);
  await expect.poll(async () => (await savedCollection(first)).waiting).toBe(1);
  const second = await openDevice(browser);
  await signIn(second, email);
  await expect.poll(() => shelfNames(second)).toHaveLength(2);

  await first.getByText('🎁').click();
  await first
    .getByTitle(/^open a .* box$/)
    .first()
    .click();
  await expect.poll(async () => (await savedCollection(first)).waiting).toBe(0);
  const { figures } = await savedCollection(first);
  expect(Object.values(figures).reduce((sum, count) => sum + count, 0)).toBe(3);

  await comeBack(second);
  await expect(second.getByText('×1')).toBeHidden();
  await second.getByRole('button', { name: /view my collection/ }).click();
  await expect(second.getByText('my collection', { exact: true })).toBeVisible();
  expect(await savedCollection(second)).toEqual(await savedCollection(first));
});

// Opens the next waiting box with a fixed roll of the dice, and closes the window.
async function openBox(page, roll) {
  await page.evaluate((value) => (Math.random = () => value), roll);
  await page.getByText('🎁').click();
  await page.getByTitle('open a Nyota — I Am the Seasons box').click();
  await expect(page.getByText(/everyday little friend|shimmers!|lucky you!/).first()).toBeVisible();
  await page.getByRole('button', { name: 'close', exact: true }).click();
}

for (const waiting of [1, 2]) {
  test(`one box opened on two devices before they sync, with ${waiting} waiting`, async ({
    browser,
  }) => {
    const email = newEmail('same-box');
    const first = await openDevice(browser, {
      collection: starters,
      displayed: ['ny-genesis'],
      pending: waiting === 2 ? [2, 1] : [2],
    });
    await signUp(first, email);
    await expect.poll(async () => (await savedCollection(first)).waiting).toBe(waiting);
    const second = await openDevice(browser);
    await signIn(second, email);
    await expect(second.getByText(`×${waiting}`, { exact: true })).toBeVisible();

    await second.route('**/api/collection', (route) => route.abort());
    await openBox(first, 0.5);
    await expect.poll(async () => (await savedCollection(first)).waiting).toBe(waiting - 1);
    const firstFigures = (await savedCollection(first)).figures;
    await openBox(second, 0.9999);
    // A second tab on that device holds the same unsent figure.
    const tab = await second.context().newPage();
    await tab.route('**/api/collection', (route) => route.abort());
    await tab.goto('/');
    await expect(tab.getByText('☁ synced')).toBeVisible();

    for (const page of [second, tab]) {
      await page.unroute('**/api/collection');
      await comeBack(page);
      const notice = page.getByText(/Walking Into Spring couldn't stay/);
      if (waiting === 1) await expect(notice).toBeVisible();
      await expect.poll(async () => (await savedCollection(page)).waiting).toBe(0);
      if (waiting === 2) await expect(notice).toBeHidden();
    }
    const both = waiting === 2 ? { ...firstFigures, 'ny-secret': 1 } : firstFigures;
    expect(await savedCollection(second)).toMatchObject({ figures: both, waiting: 0 });
  });
}

test('figures earned offline are saved when the connection returns', async ({ browser }) => {
  const email = newEmail('offline-box');
  const page = await openDevice(browser);
  await signUp(page, email);
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(1);
  await page.route('**/api/collection', (route) => route.abort());
  await page.getByText('🎁').click();
  await page
    .getByTitle(/^open a .* box$/)
    .first()
    .click();
  await expect(page.getByText(/everyday little friend|shimmers!|lucky you!/).first()).toBeVisible();
  await page.reload();
  expect((await savedCollection(page)).waiting).toBe(1);
  await page.unroute('**/api/collection');
  await comeBack(page);
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(0);
});

test('a shelf rearranged offline keeps its order through a reload and reaches the account', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('offline-shelf'));
  await expect
    .poll(async () => (await savedCollection(page)).displayed)
    .toEqual(['ny-genesis', 'ny-wisteria']);
  const [first, second] = await shelfNames(page);
  await page.route('**/api/collection', (route) => route.abort());
  const source = await shelfFigures(page).filter({ hasText: first }).boundingBox();
  const target = await shelfFigures(page).filter({ hasText: second }).boundingBox();
  await page.mouse.move(source.x + 40, source.y + 40);
  await page.mouse.down();
  await page.mouse.move(target.x + 40, target.y + 40, { steps: 20 });
  await page.mouse.up();
  await expect.poll(() => shelfNames(page)).toEqual([second, first]);
  await page.reload();
  await page.unroute('**/api/collection');
  await comeBack(page);
  await expect
    .poll(async () => (await savedCollection(page)).displayed)
    .toEqual(['ny-wisteria', 'ny-genesis']);
  expect(await shelfNames(page)).toEqual([second, first]);
});

test('opening the app with everything already saved sends nothing back', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('first-sync'));
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(1);
  const saved = await savedCollection(page);
  const sent = [];
  page.on('request', (request) => {
    if (request.url().includes('/api/collection')) sent.push(request.postDataJSON());
  });
  await page.reload();
  await expect(page.getByText('☁ synced')).toBeVisible();
  await expect.poll(() => sent.length).toBeGreaterThan(0);
  await page.waitForTimeout(1_000);
  expect(sent.map(({ boxes, sessions }) => boxes.length + sessions.length)).toEqual(
    sent.map(() => 0),
  );
  expect(await savedCollection(page)).toEqual(saved);
});

test('another account in the same browser does not get the first one’s figures', async ({
  browser,
}) => {
  const page = await openDevice(browser, {
    collection: { ...starters, 'ny-secret': 1 },
    displayed: ['ny-secret'],
    pending: [],
  });
  const email = newEmail('owner');
  await signUp(page, email);
  await expect.poll(async () => (await savedCollection(page)).figures).toHaveProperty('ny-secret');
  await signOut(page);
  await expect.poll(() => savedCollection(page)).toBe(401);
  await signUp(page, newEmail('visitor'));
  await expect.poll(async () => (await savedCollection(page)).displayed).not.toBeNull();
  expect((await savedCollection(page)).figures).not.toHaveProperty('ny-secret');
});

test('a first visit says what the app is and links its policies', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'welcome to Focus Friends!' })).toBeVisible();
  await expect(page.getByText('collectible shelf')).toBeVisible();
  await expect(page.getByText("you don't need an account")).toBeVisible();
  await expect(page.getByRole('link', { name: 'privacy policy' })).toHaveAttribute(
    'href',
    '/privacy',
  );
});

test('a shared link has a preview image', async ({ page, request }) => {
  await page.goto('/');
  const url = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(new URL(url).pathname).toBe('/collection-preview.png');
  const image = await request.get(new URL(url).pathname);
  expect(image.headers()['content-type']).toBe('image/png');
});

test('sharing a shelf copies a link that shows it to anyone', async ({ browser }) => {
  const context = await browser.newContext({ permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('focus-friends-user-name', 'Private Name');
    localStorage.setItem(
      'focus-friends-state',
      JSON.stringify({
        collection: { 'ny-genesis': 1, 'ny-secret': 2 },
        displayed: ['ny-secret', 'ny-genesis'],
      }),
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'share my shelf' }).click();
  await expect(page.getByRole('button', { name: 'link copied!' })).toBeVisible();
  const link = await page.evaluate(() => navigator.clipboard.readText());

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(link);
  await expect(visitor.getByRole('heading', { name: 'a shelf of 2 friends' })).toBeVisible();
  await expect(visitor.getByRole('listitem')).toHaveText([/Walking Into Spring/, /Genesis/]);
  expect(await visitor.content()).not.toContain('Private Name');

  const imageUrl = await visitor.locator('meta[property="og:image"]').getAttribute('content');
  await expect(visitor.locator('meta[property="og:image:alt"]')).toHaveAttribute(
    'content',
    /Walking Into Spring, Genesis/,
  );
  const image = await visitor.request.get(imageUrl, { maxRedirects: 0 });
  expect(image.status()).toBe(200);
  expect(image.headers()['content-type']).toBe('image/png');
});

test('sharing the full collection is optional and keeps displayed figures first', async ({
  browser,
}) => {
  const page = await openDevice(browser, {
    collection: { 'ny-genesis': 1, 'nfl-home': 2, 'nas-wishing': 1 },
    displayed: ['nfl-home'],
  });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const share = page.getByRole('button', { name: 'share my shelf' });
  await share.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'shelf only (1)' })).toBeFocused();
  await dialog.getByRole('button', { name: 'shelf only (1)' }).click();
  await expect(page.getByText('link copied!')).toBeVisible();
  const shelf = await page.evaluate(() => navigator.clipboard.readText());
  expect(new URL(shelf).pathname).toBe('/shelf/nfl-home');
  const visitor = await browser.newPage({ viewport: { width: 375, height: 812 } });
  await visitor.goto(shelf);
  await expect(visitor.getByRole('listitem')).toHaveText([/Home/]);
  await expect(share).toBeVisible();
  await share.click();
  await dialog.getByRole('button', { name: 'shelf + full collection (3)' }).click();
  await expect(page.getByText('link copied!')).toBeVisible();
  const full = await page.evaluate(() => navigator.clipboard.readText());
  await visitor.goto(full);
  await expect(visitor.getByRole('heading', { level: 1 })).toHaveText('a collection of 3 friends');
  await expect(visitor.getByRole('listitem')).toHaveText([/Home/, /Genesis/, /Wishing Star/]);
  await expect(visitor.locator('meta[property="og:image:alt"]')).toHaveAttribute(
    'content',
    /Home, Genesis, Wishing Star/,
  );
  await expect(visitor.locator('li img')).toHaveCount(3);
  expect(await visitor.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    375,
  );
  await visitor.close();
});

test('a collection can be shared without displaying any figures', async ({ browser }) => {
  const page = await openDevice(browser, { collection: { 'nas-wishing': 1 }, displayed: [] });
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: 'share my collection' }).click();
  await expect(page.getByText('link copied!')).toBeVisible();
  await page.goto(await page.evaluate(() => navigator.clipboard.readText()));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('a collection of 1 friend');
  await expect(page.getByRole('listitem')).toHaveText([/Wishing Star/]);
});

test('a shelf link shows only figures the app knows', async ({ page }) => {
  await page.goto('/shelf/ny-genesis_buy-my-stuff_ny-genesis');
  await expect(page.getByRole('heading', { name: 'a shelf of 1 friend' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('buy');
  await page.goto('/shelf/ny-genesis~ny-genesis_buy-my-stuff_nfl-home');
  await expect(page.getByRole('listitem')).toHaveText([/Genesis/, /Home/]);
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    'content',
    /shelf-image\/ny-genesis~nfl-home\?/,
  );
  await page.goto('/shelf/buy-my-stuff');
  await expect(page).toHaveURL('/');
});

test('the privacy policy and terms are linked from the app', async ({ browser }) => {
  const page = await openDevice(browser);
  for (const [link, title] of [
    ['privacy', 'Privacy policy'],
    ['terms', 'Terms of service'],
  ]) {
    await page.getByRole('link', { name: link }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(title);
    await page.getByRole('link', { name: 'Focus Friends' }).click();
  }
});

// Everything this browser keeps for its accounts, in both kinds of storage.
const accountSaves = (page) =>
  page.evaluate(async () => {
    const saves = Object.keys(localStorage)
      .filter((key) => key.startsWith('focus-friends-account:'))
      .map((key) => localStorage.getItem(key));
    const done = (request) =>
      new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
    if ((await indexedDB.databases()).some(({ name }) => name === 'focus-friends-boards')) {
      const db = await done(indexedDB.open('focus-friends-boards'));
      for (const name of db.objectStoreNames) {
        saves.push(JSON.stringify(await done(db.transaction(name).objectStore(name).getAll())));
      }
      db.close();
    }
    return saves.join();
  });

test('a returning visit shows the last synced tasks before the account answers', async ({
  browser,
}) => {
  const email = newEmail('return');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await addTask(laptop, 'From last time');
  await expect.poll(() => savedTitles(laptop)).toEqual(['From last time']);
  await expect.poll(() => accountSaves(laptop)).toContain('From last time');
  await laptop.goto('/privacy');

  const phone = await openDevice(browser);
  await signIn(phone, email);
  await addTask(phone, 'Added elsewhere');
  await expect.poll(() => savedTitles(phone)).toEqual(['From last time', 'Added elsewhere']);

  let answer;
  const held = new Promise((resolve) => (answer = resolve));
  const hold = async (route) => {
    await held;
    await route.continue();
  };
  await laptop.route('**/api/auth/get-session', hold);
  await laptop.goto('/');
  await expect(task(laptop, 'From last time')).toBeVisible();
  await expect(task(laptop, 'Added elsewhere')).toHaveCount(0);
  await expect(laptop.locator('[inert]').getByTitle('add a task')).toBeVisible();

  answer();
  await expect(task(laptop, 'Added elsewhere')).toBeVisible();
  await expect(task(laptop, 'From last time')).toHaveCount(1);
  await addTask(laptop, 'Editable again');
});

test('signing out removes the saved copy of the synced tasks', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('forget'));
  await addTask(page, 'Private errand');
  await expect.poll(() => accountSaves(page)).toContain('Private errand');
  await expect.poll(() => savedTitles(page)).toEqual(['Private errand']);

  await signOut(page);
  await expect(googleButton(page)).toBeVisible();
  await expect.poll(() => accountSaves(page)).not.toContain('Private errand');
  await signUp(page, newEmail('next'));
  await expect(task(page, 'Private errand')).toHaveCount(0);
});

test('a session that ended while away removes the saved copy of the tasks', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('expired'));
  await addTask(page, 'Private errand');
  await expect.poll(() => accountSaves(page)).toContain('Private errand');
  await expect.poll(() => savedTitles(page)).toEqual(['Private errand']);
  await page.context().clearCookies();
  await page.reload();
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Private errand')).toHaveCount(0);
  await expect.poll(() => accountSaves(page)).not.toContain('Private errand');
});

const checkFailedNotice = (page) => page.getByText(/Couldn't reach the sync server/);

test('a session check that fails at startup keeps the account’s board and boxes until it works', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('check-fails'));
  await addTask(page, 'Account errand');
  await expect.poll(() => accountSaves(page)).toContain('Account errand');
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(1);

  let failing = true;
  let checks = 0;
  await page.route('**/api/auth/get-session', (route) => {
    checks++;
    return failing ? route.fulfill({ status: 500, body: '{}' }) : route.continue();
  });
  await page.reload();
  await expect(checkFailedNotice(page)).toBeVisible();
  await expect(task(page, 'Account errand')).toBeVisible();
  await addTask(page, 'Added meanwhile');
  await expect(googleButton(page)).toHaveCount(0);

  // A box earned meanwhile stays with the account.
  await page.clock.install();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(11_000);
  await page.clock.resume();
  await page.getByRole('button', { name: 'save it for later' }).click();
  expect(await accountSaves(page)).toContain('Account errand');
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(2);
  const failedChecks = checks;
  await page.waitForTimeout(1_000);
  expect(checks).toBe(failedChecks);

  failing = false;
  await page.getByRole('button', { name: 'try again' }).click();
  await expect(page.getByText('☁ synced')).toBeVisible();
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(2);
  await expect.poll(() => savedTitles(page)).toEqual(['Account errand', 'Added meanwhile']);
});

test('after signing out, a slow or failed session check never shows the account again', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('signed-out-check'));
  await addTask(page, 'Private errand');
  await expect.poll(() => accountSaves(page)).toContain('Private errand');
  // The page now starts with this account's saved board.
  await page.reload();
  await expect(task(page, 'Private errand')).toBeVisible();
  await signOut(page);
  await expect(googleButton(page)).toBeVisible();

  const held = [];
  await page.route('**/api/auth/get-session', async (route) => {
    await new Promise((resolve) => held.push(resolve));
    await route.continue().catch(() => {});
  });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect.poll(() => held.length).toBeGreaterThan(0);
  await expect(task(page, 'Private errand')).toHaveCount(0);
  await expect(googleButton(page)).toBeVisible();
  for (const answer of held) answer();
  await page.unroute('**/api/auth/get-session');

  await page.route('**/api/auth/get-session', (route) =>
    route.fulfill({ status: 500, body: '{}' }),
  );
  // The auth client checks on visibilitychange at most every 5 seconds.
  await page.waitForTimeout(5_100);
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForTimeout(500);
  await expect(task(page, 'Private errand')).toHaveCount(0);
  await expect(checkFailedNotice(page)).toHaveCount(0);
  await page.reload();
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Private errand')).toHaveCount(0);
  await addTask(page, 'Guest errand');
});

const greeting = (page, name) => page.getByText(`hey there, ${name}!`);

async function rename(page, name, button = 'change your name') {
  await page.getByTitle(button).click();
  await page.getByRole('textbox', { name: 'your name' }).fill(name);
  await page.getByRole('button', { name: 'save', exact: true }).click();
}

test('a changed name follows the account and leaves the browser’s own name alone', async ({
  browser,
}) => {
  const email = newEmail('name');
  const laptop = await openDevice(browser);
  await rename(laptop, 'gadf', 'add your name');
  await expect(greeting(laptop, 'gadf')).toBeVisible();
  await signUp(laptop, email);
  await expect(greeting(laptop, 'gadf')).toBeVisible();

  // Nobody has chosen a name for the account, so this device uses the one from Google.
  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(greeting(phone, 'Test')).toBeVisible();

  await rename(laptop, '  Robin  ');
  await expect(greeting(laptop, 'Robin')).toBeVisible();
  await phone.reload();
  await expect(greeting(phone, 'Robin')).toBeVisible();

  // The saved name shows before the account answers.
  await laptop.route('**/api/auth/get-session', () => {});
  await laptop.reload();
  await expect(greeting(laptop, 'Robin')).toBeVisible();
  await expect(laptop.getByTitle('change your name')).toBeDisabled();
  await laptop.unroute('**/api/auth/get-session');
  await laptop.reload();

  await signOut(laptop);
  await expect(greeting(laptop, 'gadf')).toBeVisible();
  await expect.poll(() => accountSaves(laptop)).not.toContain('Robin');
});

test('a name that fails to save says so and can be tried again', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('rename'));
  await page.route('**/api/auth/update-user', (route) => route.abort());
  await rename(page, 'Robin');
  await expect(page.getByRole('alert')).toHaveText("Couldn't save that. Please try again.");
  await page.unroute('**/api/auth/update-user');
  await page.getByRole('button', { name: 'save', exact: true }).click();
  await expect(greeting(page, 'Robin')).toBeVisible();

  const tooLong = await page.request.post('/api/auth/update-user', {
    headers: { origin: new URL(page.url()).origin },
    data: { nickname: 'x'.repeat(31) },
  });
  expect(tooLong.status()).toBe(400);
});

const focused = (id, daysAgo, task) => ({
  id,
  endedAt: Date.now() - daysAgo * 86_400_000,
  seconds: 1500,
  task,
});
const savedSessions = async (page) => {
  const response = await page.request.post('/api/collection', { data: { boxes: [] } });
  return (await response.json()).sessions.map(({ task }) => task);
};
const localSessions = (page, key) =>
  page.evaluate(
    (prefix) =>
      Object.keys(localStorage)
        .filter((name) => name.startsWith(prefix))
        .flatMap((name) => JSON.parse(localStorage.getItem(name)).sessions.map(({ task }) => task)),
    key,
  );

test('focus history follows the account, and signing out brings back the browser’s own', async ({
  browser,
}) => {
  const email = newEmail('history');
  const save = (sessions) => ({ boxes: [], displayed: [], sessions });
  const laptop = await openDevice(
    browser,
    save([focused('old', 200, 'Long ago'), focused('one', 0, 'Laptop work')]),
  );
  const phone = await openDevice(browser, save([focused('two', 0, 'Phone work')]));
  await signUp(laptop, email);
  await expect.poll(() => savedSessions(laptop)).toEqual(['Laptop work']);
  // The account keeps the old one, so this device doesn't have to.
  await expect.poll(() => localSessions(laptop, 'focus-friends-account:')).toEqual(['Laptop work']);
  let requests = 0;
  laptop.on('request', (request) => request.url().includes('/api/collection') && requests++);
  await laptop.waitForTimeout(1_000);
  expect(requests).toBe(0);

  await signIn(phone, email);
  await expect
    .poll(async () => (await savedSessions(phone)).sort())
    .toEqual(['Laptop work', 'Phone work']);
  await comeBack(laptop);
  await laptop.getByRole('button', { name: 'focus history' }).click();
  const history = laptop.getByRole('dialog', { name: 'focus history' });
  await expect(history).toContainText('50 min');
  await expect(history.getByText('Phone work')).toBeVisible();
  await laptop.getByTitle('close').click();

  await signOut(laptop);
  await laptop.getByRole('button', { name: 'focus history' }).click();
  await expect(history.getByText('Laptop work')).toBeVisible();
  await expect(history.getByText('Phone work')).toHaveCount(0);
  await laptop.getByTitle('close').click();

  // Someone else in the same browser gets none of it.
  await signUp(laptop, newEmail('history-visitor'));
  await expect.poll(async () => (await savedCollection(laptop)).displayed).not.toBeNull();
  expect(await savedSessions(laptop)).toEqual([]);
});

test('a session finished offline reaches the account, and deleting the account removes it', async ({
  browser,
}) => {
  const email = newEmail('history-offline');
  const page = await openDevice(browser);
  await signUp(page, email);
  await addTask(page, 'Offline task');
  await expect.poll(() => savedSessions(page)).toEqual([]);
  await page.clock.install();
  await page.route('**/api/collection', (route) => route.abort());
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByLabel("what's it for?").selectOption({ label: 'Offline task' });
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await page.getByRole('button', { name: 'start · 15 min' }).click();
  await page.clock.runFor(15 * 60_000 + 1_000);
  await page.getByRole('button', { name: 'mark it done' }).click();
  await expect(page.getByText('“Offline task” is done!')).toBeVisible();
  await page.getByRole('button', { name: 'save it for later' }).click();
  expect(await savedSessions(page)).toEqual([]);
  await page.unroute('**/api/collection');
  await comeBack(page);
  await expect.poll(() => savedSessions(page)).toEqual(['Offline task']);

  await page.getByRole('button', { name: 'your account' }).click();
  await page.getByRole('button', { name: 'delete account' }).click();
  await page.getByRole('button', { name: 'delete for good' }).click();
  await expect(googleButton(page)).toBeVisible();
  await signUp(page, email);
  await expect.poll(async () => (await savedCollection(page)).displayed).not.toBeNull();
  expect(await savedSessions(page)).toEqual([]);
});

test('a session that ran out while the app was closed reaches the account, and signing out forgets its task', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('timer-closed'));
  await addTask(page, 'Closed-app task');
  const { waiting } = await savedCollection(page);
  const start = async () => {
    await page.getByRole('button', { name: 'start session', exact: true }).click();
    await page.getByLabel("what's it for?").selectOption({ label: 'Closed-app task' });
    await page.getByRole('button', { name: /^start · 45 min/ }).click();
  };
  const savedTimer = () => page.evaluate(() => localStorage.getItem('focus-friends-timer'));
  await start();
  await expect.poll(savedTimer).toContain('Closed-app task');
  await page.goto('/privacy');
  await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('focus-friends-timer'));
    saved.timer.endsAt = Date.now() - 60_000;
    localStorage.setItem('focus-friends-timer', JSON.stringify(saved));
  });
  await page.goto('/');
  await expect(page.getByText('you focused on “Closed-app task”')).toBeVisible();
  await expect.poll(() => savedSessions(page)).toEqual(['Closed-app task']);
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(waiting + 1);

  await page.getByRole('button', { name: 'save it for later' }).click();
  await start();
  await expect.poll(savedTimer).toContain('Closed-app task');
  await signOut(page);
  await expect(googleButton(page)).toBeVisible();
  await expect.poll(savedTimer).not.toContain('Closed-app task');
  await expect(page.locator('header')).toContainText('/ 45:00');
});

const startSession = async (page, name, task) => {
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  if (task) await page.getByLabel("what's it for?").selectOption({ label: task });
  await page.getByRole('button', { name }).click();
};
const isIdle = (page) =>
  expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();

test('devices share one timer, which any of them can pause, end or finish', async ({ browser }) => {
  test.slow();
  const email = newEmail('shared-timer');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  await addTask(laptop, 'Shared task');
  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(task(phone, 'Shared task')).toBeVisible();
  const { waiting } = await savedCollection(phone);

  await startSession(laptop, /^start · 45 min/, 'Shared task');
  await expect(phone.locator('header')).toContainText('focusing on: Shared task');
  await phone.getByRole('button', { name: 'pause' }).click();
  await expect(laptop.locator('header')).toContainText('paused');
  await laptop.getByRole('button', { name: 'resume' }).click();
  await expect(phone.locator('header')).toContainText('focusing…');
  await phone.getByTitle('end session').click();
  await isIdle(laptop);

  await startSession(phone, 'or try a 10-second peek');
  await expect(laptop.getByTitle('end session')).toBeVisible();
  for (const device of [laptop, phone]) {
    await expect(device.getByText('nice work!')).toBeVisible({ timeout: 15_000 });
  }
  await expect.poll(async () => (await savedCollection(phone)).waiting).toBe(waiting + 1);

  // A third device shows what's running, not what already finished.
  const tablet = await openDevice(browser);
  await signIn(tablet, email);
  await isIdle(tablet);
  await laptop.getByRole('button', { name: 'save it for later' }).click();
  await startSession(laptop, /^start · 45 min/);
  await expect(tablet.getByTitle('end session')).toBeVisible();
  // The new session closes the last one's window.
  await expect(phone.getByText('nice work!')).toBeHidden();
});

test('a device that was offline follows the newest change, and its own reaches the others', async ({
  browser,
}) => {
  test.slow();
  const email = newEmail('offline-timer');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  const phone = await openDevice(browser);
  await signIn(phone, email);
  await startSession(laptop, /^start · 45 min/);
  await expect(phone.getByTitle('end session')).toBeVisible();

  // The laptop pauses offline, then the phone ends the session: the end is newer.
  await laptop.context().setOffline(true);
  await laptop.getByRole('button', { name: 'pause' }).click();
  await phone.getByTitle('end session').click();
  await laptop.context().setOffline(false);
  await comeBack(laptop);
  await isIdle(laptop);
  await isIdle(phone);

  // Started offline, it reaches the phone once the laptop is back.
  await laptop.context().setOffline(true);
  await startSession(laptop, /^start · 45 min/);
  await laptop.context().setOffline(false);
  await comeBack(laptop);
  await expect(phone.getByTitle('end session')).toBeVisible();
});

test('signing in keeps the session the account is running, or brings this browser’s along', async ({
  browser,
}) => {
  test.slow();
  const email = newEmail('timer-sign-in');
  const laptop = await openDevice(browser);
  await startSession(laptop, /^start · 45 min/);
  await signUp(laptop, email);
  await expect(laptop.getByTitle('end session')).toBeVisible();
  const phone = await openDevice(browser);
  // Ended here before signing in, which is newer but isn't the account's session.
  await startSession(phone, /^start · 45 min/);
  await phone.getByTitle('end session').click();
  await signIn(phone, email);
  await expect(phone.getByTitle('end session')).toBeVisible();
  await expect(laptop.getByTitle('end session')).toBeVisible();

  // Signing out leaves the account's session alone, whatever happens here next.
  await signOut(phone);
  await expect(googleButton(phone)).toBeVisible();
  await phone.getByTitle('end session').click();
  await comeBack(laptop);
  await expect(laptop.getByTitle('end session')).toBeVisible();
});

test('the account window holds the address, and a phone can open it', async ({ browser }) => {
  const email = newEmail('account');
  const page = await openDevice(browser);
  await signUp(page, email);
  await expect(page.getByText(email)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /sign out|delete account/ })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 700 });
  await expectAccessible(page, 'signed in');
  await page.getByRole('button', { name: 'your account' }).click();
  const dialog = page.getByRole('dialog', { name: 'your account' });
  await expect(dialog).toContainText(`signed in as ${email}`);
  await expect(page.getByText('collectible shelf')).toHaveCount(0);
  await expect(dialog.getByRole('link')).toHaveText(['privacy', 'terms']);
  await expectAccessible(page, 'your account');
  await dialog.getByRole('button', { name: 'delete account' }).click();
  await expect(dialog.getByRole('button', { name: 'keep it' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'your account' })).toBeFocused();
});

test('a task put back and a session picked up again reach the other device', async ({
  browser,
}) => {
  const email = newEmail('undo');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  for (const title of ['One', 'Two', 'Three']) await addTask(laptop, title);
  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(task(phone, 'Two')).toBeVisible();

  await laptop.getByRole('button', { name: 'remove Two' }).click();
  await expect(task(phone, 'Two')).toHaveCount(0);
  await laptop.getByRole('button', { name: 'undo' }).click();
  await expect(task(phone, 'Two')).toBeVisible();
  await expect.poll(() => savedTitles(phone)).toEqual(['One', 'Two', 'Three']);

  await laptop.getByRole('button', { name: 'start session' }).click();
  await laptop.getByRole('button', { name: /^start ·/ }).click();
  const timer = phone.getByRole('group', { name: 'session timer' });
  await expect(timer).toBeVisible();
  await laptop.getByRole('button', { name: 'end session' }).click();
  await expect(timer).toHaveCount(0);
  await laptop.getByRole('button', { name: 'undo' }).click();
  await expect(timer).toContainText('focusing…');
});

test('the account window stays open while the board loads behind it', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('early'));
  await addTask(page, 'Loads late');
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await page.route('**/api/auth/get-session*', async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  const accountButton = page.getByRole('button', { name: 'your account' });
  await accountButton.click();
  const signOutButton = page.getByRole('button', { name: 'sign out' });
  await expect(signOutButton).toBeDisabled();
  release();
  await expect(signOutButton).toBeEnabled();
  await expect(page.getByText('☁ synced')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(accountButton).toBeFocused();
  await accountButton.click();
  await signOutButton.click();
  await expect(googleButton(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the sync code loads only for an account, and a failed load can be tried again', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const syncCode = /\/SyncedBoard\b/;
  const loads = [];
  page.on('request', (request) => syncCode.test(request.url()) && loads.push(request.url()));
  await page.reload();
  await expect(googleButton(page)).toBeVisible();
  await addTask(page, 'Signed out');
  expect(loads).toEqual([]);

  await signUp(page, newEmail('late-code'));
  await page.route(syncCode, (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Couldn't load your synced board.")).toBeVisible();
  await page.unroute(syncCode);
  await page.getByRole('button', { name: 'try again' }).click();
  await expect(page.getByText('☁ synced')).toBeVisible();
});
