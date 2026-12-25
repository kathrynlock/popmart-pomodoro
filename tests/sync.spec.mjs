import { expect, test } from '@playwright/test';

const password = 'synthetic-password-123';
const newEmail = (label) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
const card = (page, title) => page.getByRole('button', { name: new RegExp(title) }).first();
const task = (page, title) => page.getByText(title, { exact: true });

const devices = [];
test.afterEach(() => Promise.all(devices.splice(0).map((context) => context.close())));

async function openDevice(browser) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    reducedMotion: 'reduce',
  });
  devices.push(context);
  const page = await context.newPage();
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
  await expect(page.getByText(`synced as ${email}`)).toBeVisible();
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
  await page.getByPlaceholder('what needs doing?').fill(title);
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
  await card(phone, 'Shared errand').getByRole('button', { name: 'start ›' }).click();
  await expect(card(phone, 'Shared errand').getByRole('button', { name: 'done ›' })).toBeVisible();

  await expect(card(laptop, 'Shared errand').getByRole('button', { name: 'done ›' })).toBeVisible();

  await drag(laptop, 'Second errand', 'Shared errand');
  await expect(card(laptop, 'Second errand').getByRole('button', { name: '‹ back' })).toBeVisible();
  await expect.poll(() => savedTitles(laptop)).toEqual(['Second errand', 'Shared errand']);
  await expect(phone.getByText(/errand$/)).toHaveText(['Second errand', 'Shared errand']);
  await expect(card(phone, 'Second errand').getByRole('button', { name: '‹ back' })).toBeVisible();

  await card(phone, 'Shared errand').getByTitle('remove').click();
  await expect(task(phone, 'Shared errand')).toHaveCount(0);
  await expect(task(laptop, 'Shared errand')).toHaveCount(0);
  await expect(task(laptop, 'Second errand')).toBeVisible();
});

test('a device with an out-of-date board cannot overwrite newer changes', async ({ browser }) => {
  const email = newEmail('stale');
  const laptop = await openDevice(browser);
  await signUp(laptop, email);
  const phone = await openDevice(browser);
  // Without live updates the phone keeps showing the board it loaded.
  await phone.route('**/fate-live**', (route) => route.abort());
  await signIn(phone, email);

  await addTask(laptop, 'Laptop change');
  await phone.getByTitle('add a task').first().click();
  await phone.getByPlaceholder('what needs doing?').fill('Stale phone change');
  await phone.getByRole('button', { name: 'add it' }).click();

  await expect(phone.getByText(/changed on another device/)).toBeVisible();
  await expect(task(phone, 'Laptop change')).toBeVisible();
  await expect(task(phone, 'Stale phone change')).toHaveCount(0);
  expect(await savedTitles(phone)).toEqual(['Laptop change']);

  await addTask(phone, 'Phone retry');
  await laptop.reload();
  await expect(laptop.getByText(/change$|retry$/)).toHaveText(['Laptop change', 'Phone retry']);

  const board = await savedBoard(phone);
  const stale = await fate(phone, {
    kind: 'mutation',
    name: 'board.replaceTasks',
    input: { id: board.id, revision: board.revision - 1, tasks: [] },
  });
  expect(stale.error.message).toContain('changed on another device');
  expect(await savedTitles(phone)).toEqual(['Laptop change', 'Phone retry']);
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
    await card(page, title).getByRole('button', { name: 'start ›' }).click();
  }
  await card(page, 'Second quick').getByTitle('remove').click();
  await expect(page.getByRole('button', { name: 'done ›', exact: true })).toHaveCount(2);
  await page.unrouteAll({ behavior: 'wait' });

  await expect
    .poll(async () => (await savedBoard(page)).tasks)
    .toEqual([
      { id: 1, title: 'First quick', desc: '', status: 'progress' },
      { id: 3, title: 'Third quick', desc: '', status: 'progress' },
    ]);
  await expect(page.getByText(/changed on another device|Couldn't reach/)).toHaveCount(0);
});

test('a board that fails to load keeps the app usable and can be retried', async ({ browser }) => {
  const page = await openDevice(browser);
  const email = newEmail('offline');
  await signUp(page, email);
  await addTask(page, 'Survives an outage');
  await expect.poll(() => savedTitles(page)).toEqual(['Survives an outage']);

  await page.route('**/fate', (route) => route.abort());
  await page.reload();
  await expect(page.getByText("Couldn't load your synced board.")).toBeVisible();
  await expect(page.getByRole('button', { name: 'start session', exact: true })).toBeVisible();

  await page.unroute('**/fate');
  await page.getByRole('button', { name: 'try again' }).click();
  await expect(task(page, 'Survives an outage')).toBeVisible();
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

  await page.getByRole('button', { name: 'sign out' }).click();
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
  const phone = await openDevice(browser);
  await phone.evaluate((tasks) => {
    const save = JSON.parse(localStorage.getItem('focus-friends-state'));
    localStorage.setItem('focus-friends-state', JSON.stringify({ ...save, tasks }));
  }, guestTasks);
  await phone.reload();
  await signIn(phone, email);

  const offer = phone.getByRole('button', { name: 'bring over 2 tasks from this browser' });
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

  await phone.getByRole('button', { name: 'sign out' }).click();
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
  await expect(page.getByText(`synced as ${email}`)).toBeVisible();
  expect(page.url()).toBe(`${origin}/`);
});

test('deleting an account removes its board and keeps the guest board', async ({ browser }) => {
  const email = newEmail('delete');
  const page = await openDevice(browser);
  await signUp(page, email);
  await addTask(page, 'Gone for good');
  await expect.poll(() => savedTitles(page)).toEqual(['Gone for good']);

  await page.getByRole('button', { name: 'delete account' }).click();
  await page.getByRole('button', { name: 'keep it' }).click();
  await expect(task(page, 'Gone for good')).toBeVisible();

  await page.getByRole('button', { name: 'delete account' }).click();
  await page.getByRole('button', { name: 'delete for good' }).click();
  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Sketch the onboarding flow')).toBeVisible();
  expect((await fate(page, { kind: 'query', name: 'board' })).error.code).toBe('UNAUTHORIZED');

  // The same address starts over with an empty board.
  await signUp(page, email);
  expect(await savedTitles(page)).toEqual([]);
});

test('a first visit says what the app is and links its policies', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'welcome to Focus Friends!' })).toBeVisible();
  await expect(page.getByText("you don't need an account")).toBeVisible();
  await expect(page.getByRole('link', { name: 'privacy policy' })).toHaveAttribute(
    'href',
    '/privacy',
  );
});

test('a shared link has a preview image', async ({ page, request }) => {
  await page.goto('/');
  const url = await page.locator('meta[property="og:image"]').getAttribute('content');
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
  const image = await visitor.request.get(imageUrl);
  expect(image.headers()['content-type']).toBe('image/png');
});

test('a shelf link shows only figures the app knows', async ({ page }) => {
  await page.goto('/shelf/ny-genesis_buy-my-stuff_ny-genesis');
  await expect(page.getByRole('heading', { name: 'a shelf of 1 friend' })).toBeVisible();
  await expect(page.locator('body')).not.toContainText('buy');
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
