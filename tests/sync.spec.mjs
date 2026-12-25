import { expect, test } from '@playwright/test';

const password = 'synthetic-password-123';
const newEmail = (label) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
const card = (page, title) => page.getByRole('button', { name: new RegExp(title) }).first();
const task = (page, title) => page.getByText(title, { exact: true });

const devices = [];
test.afterEach(() => Promise.all(devices.splice(0).map((context) => context.close())));

async function openDevice(browser, save) {
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    reducedMotion: 'reduce',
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
  await expect(page.getByText(`synced as ${email}`)).toBeVisible({ timeout: 15_000 });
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
  const added = page.waitForResponse((response) =>
    response.request().postData()?.includes('Third quick'),
  );
  await addTask(page, 'Third quick');
  // Nothing is in flight now, so the hold catches the first save of the changes below.
  await added;

  // The first write is slowest, so writes sent concurrently would reach the server out of order.
  const release = await holdNextSave(page);
  const saves = countSaves(page);
  for (const title of ['First quick', 'Second quick', 'Third quick']) {
    await card(page, title).getByRole('button', { name: 'start ›' }).click();
  }
  await card(page, 'Second quick').getByTitle('remove').click();
  await expect(page.getByRole('button', { name: 'done ›', exact: true })).toHaveCount(2);
  release();

  await expect
    .poll(async () => (await savedBoard(page)).tasks)
    .toEqual([
      { id: 1, title: 'First quick', desc: '', status: 'progress' },
      { id: 3, title: 'Third quick', desc: '', status: 'progress' },
    ]);
  await page.unrouteAll({ behavior: 'wait' });
  await expect(notice(page)).toHaveCount(0);
  // The three changes made while the first save was in flight went out together.
  expect(saves).toHaveLength(2);
});

// Counts the saves a page sends from now on.
function countSaves(page) {
  const saves = [];
  page.on('request', (request) => {
    if (request.postData()?.includes('board.replaceTasks')) saves.push(request);
  });
  return saves;
}

// Adds round-trip time to every request the page makes, the way a slow connection does.
async function addLatency(page, latency) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false,
    latency,
    downloadThroughput: -1,
    uploadThroughput: -1,
  });
  return () =>
    cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: 0,
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
}

// Holds the page's next save before it reaches the server, so the changes after it wait.
async function holdNextSave(page, answer = (route) => route.continue()) {
  let release;
  const released = new Promise((resolve) => (release = resolve));
  let held = false;
  await page.route('**/fate', async (route) => {
    if (held || !route.request().postData()?.includes('board.replaceTasks')) {
      return route.continue();
    }
    held = true;
    await released;
    await answer(route);
  });
  return release;
}

const seededTasks = [
  { id: 1, title: 'Alpha', desc: '', status: 'backlog' },
  { id: 2, title: 'Bravo', desc: '', status: 'backlog' },
  { id: 3, title: 'Charlie', desc: '', status: 'backlog' },
  { id: 4, title: 'Delta', desc: '', status: 'progress' },
  { id: 5, title: 'Echo', desc: 'a note', status: 'progress' },
];

// Saves a board for the page's account the way another device would, and returns it.
async function saveElsewhere(page, change) {
  const board = await savedBoard(page);
  const saved = await fate(page, {
    kind: 'mutation',
    name: 'board.replaceTasks',
    input: { id: board.id, revision: board.revision, tasks: change(board.tasks) },
  });
  expect(saved.error).toBeUndefined();
  return saved.data;
}

async function openSeededBoard(browser, label) {
  const page = await openDevice(browser);
  await signUp(page, newEmail(label));
  await saveElsewhere(page, () => seededTasks);
  await page.reload();
  await expect(task(page, 'Echo')).toBeVisible();
  return page;
}

const start = (page, title) => card(page, title).getByRole('button', { name: 'start ›' }).click();
const finish = (page, title) => card(page, title).getByRole('button', { name: 'done ›' }).click();
const remove = (page, title) => card(page, title).getByTitle('remove').click();
// Card ids in the order the board shows them, column by column.
const shownIds = (page) =>
  page
    .locator('main [data-task-id]')
    .evaluateAll((cards) => cards.map((card) => Number(card.dataset.taskId)));
const byColumn = (tasks) =>
  ['backlog', 'progress', 'done'].flatMap((status) =>
    tasks.filter((saved) => saved.status === status).map(({ id }) => id),
  );
const notice = (page) => page.getByText(/changed on another device|Couldn't reach/);

for (const latency of [0, 100, 400]) {
  test(`ten quick changes of every kind all save at +${latency} ms`, async ({ browser }) => {
    test.setTimeout(60_000);
    const page = await openSeededBoard(browser, 'mixed');
    // Tall enough that no column scrolls, so the drag lands where it aims.
    await page.setViewportSize({ width: 1280, height: 1400 });
    const restore = await addLatency(page, latency);

    // Each step waits for the board to show it, the way a person sees a change before the next.
    await start(page, 'Alpha');
    await expect(card(page, 'Alpha').getByRole('button', { name: 'start ›' })).toHaveCount(0);
    await drag(page, 'Echo', 'Delta');
    await expect
      .poll(async () => ((ids) => ids.indexOf(5) < ids.indexOf(4))(await shownIds(page)))
      .toBe(true);
    // dnd-kit ignores clicks for 50 ms after a drop.
    await page.waitForTimeout(100);
    await remove(page, 'Bravo');
    await expect(task(page, 'Bravo')).toHaveCount(0);
    await addTask(page, 'Foxtrot');
    // The new task's id comes from the board it was added to, and the next change uses it.
    await start(page, 'Foxtrot');
    await addTask(page, 'Golf');
    await remove(page, 'Charlie');
    await expect(task(page, 'Charlie')).toHaveCount(0);
    await finish(page, 'Delta');
    await start(page, 'Golf');
    await finish(page, 'Alpha');
    await expect(card(page, 'Alpha').getByRole('button', { name: 'done ›' })).toHaveCount(0);
    const shown = await shownIds(page);

    const expected = [
      { id: 1, title: 'Alpha', desc: '', status: 'done' },
      { id: 4, title: 'Delta', desc: '', status: 'done' },
      { id: 5, title: 'Echo', desc: 'a note', status: 'progress' },
      { id: 6, title: 'Foxtrot', desc: '', status: 'progress' },
      { id: 7, title: 'Golf', desc: '', status: 'progress' },
    ];
    const byId = (tasks) => tasks.toSorted((a, b) => a.id - b.id);
    await expect.poll(async () => byId((await savedBoard(page)).tasks)).toEqual(expected);
    expect(byColumn((await savedBoard(page)).tasks)).toEqual(shown);
    await expect(notice(page)).toHaveCount(0);

    await restore();
    await page.reload();
    await expect(task(page, 'Golf')).toBeVisible();
    expect(await shownIds(page)).toEqual(shown);
    await expect(page.getByText(/^(Bravo|Charlie)$/)).toHaveCount(0);
    await expect(card(page, 'Golf').getByRole('button', { name: 'done ›' })).toBeVisible();
    await expect(card(page, 'Alpha').getByRole('button', { name: '‹ back' })).toBeVisible();
  });
}

test('changes waiting behind a save that another device beat are dropped with a notice', async ({
  browser,
}) => {
  const page = await openSeededBoard(browser, 'beaten');
  const release = await holdNextSave(page);
  await start(page, 'Alpha');
  await addTask(page, 'Waiting add');
  await remove(page, 'Bravo');

  await saveElsewhere(page, (tasks) => [
    ...tasks,
    { id: 9, title: 'Laptop', desc: '', status: 'done' },
  ]);
  release();

  await expect(page.getByText(/changed on another device/)).toBeVisible();
  await expect
    .poll(() => savedTitles(page))
    .toEqual([...seededTasks.map(({ title }) => title), 'Laptop']);
  await expect(task(page, 'Laptop')).toBeVisible();
  await expect(task(page, 'Waiting add')).toHaveCount(0);
  await expect(task(page, 'Bravo')).toBeVisible();
  await expect(card(page, 'Alpha').getByRole('button', { name: 'start ›' })).toBeVisible();

  // The board works again from the newer version.
  await page.unrouteAll({ behavior: 'wait' });
  await start(page, 'Alpha');
  await expect.poll(async () => (await savedBoard(page)).tasks[0].status).toBe('progress');
});

test('changes waiting behind a save whose answer holds a newer board are dropped with a notice', async ({
  browser,
}) => {
  const page = await openSeededBoard(browser, 'newer-answer');
  // The server reads the board back after saving, so another device can save in between.
  const release = await holdNextSave(page, async (route) => {
    const response = await route.fetch();
    const newer = await saveElsewhere(page, (tasks) => [
      ...tasks,
      { id: 9, title: 'Laptop', desc: '', status: 'done' },
    ]);
    const json = await response.json();
    for (const { data } of json.results) {
      if (data?.tasks) Object.assign(data, { revision: newer.revision, tasks: newer.tasks });
    }
    await route.fulfill({ json, response });
  });
  await page.setViewportSize({ width: 1280, height: 1400 });
  await start(page, 'Alpha');
  await expect(card(page, 'Alpha').getByRole('button', { name: 'start ›' })).toHaveCount(0);
  // A reorder saves the whole list it was made on, which has no Laptop.
  await drag(page, 'Echo', 'Delta');
  await expect
    .poll(async () => ((ids) => ids.indexOf(5) < ids.indexOf(4))(await shownIds(page)))
    .toBe(true);
  // dnd-kit ignores clicks for 50 ms after a drop.
  await page.waitForTimeout(100);
  await addTask(page, 'Waiting add');
  release();

  await expect(page.getByText(/changed on another device/)).toBeVisible();
  await expect(task(page, 'Laptop')).toBeVisible();
  await expect(task(page, 'Waiting add')).toHaveCount(0);
  const saved = await savedBoard(page);
  expect(saved.tasks.map(({ title }) => title)).toEqual([
    ...seededTasks.map(({ title }) => title),
    'Laptop',
  ]);
  expect(saved.tasks[0].status).toBe('progress');
});

test('a change made while a refused save reloads the board is followed by a notice', async ({
  browser,
}) => {
  const page = await openSeededBoard(browser, 'refused-reload');
  const release = await holdNextSave(page);
  await start(page, 'Alpha');
  await saveElsewhere(page, (tasks) => [
    ...tasks,
    { id: 9, title: 'Laptop', desc: '', status: 'done' },
  ]);
  // Hold the first read after the refusal; the board's reload waits behind it.
  let releaseRead;
  const readReleased = new Promise((resolve) => (releaseRead = resolve));
  let readHeld;
  const holdingRead = new Promise((resolve) => (readHeld = resolve));
  let armed = false;
  await page.route('**/fate', async (route) => {
    if (!armed || route.request().postData()?.includes('board.replaceTasks')) {
      return route.fallback();
    }
    armed = false;
    readHeld();
    await readReleased;
    await route.continue();
  });
  armed = true;
  release();
  await holdingRead;

  // Whatever the screen said before, the change below needs its own word.
  const dismiss = page.getByTitle('dismiss');
  if (await dismiss.isVisible()) await dismiss.click();
  await addTask(page, 'During reload');
  releaseRead();

  await expect(page.getByText(/changed on another device/)).toBeVisible();
  await expect(task(page, 'Laptop')).toBeVisible();
  await expect(task(page, 'During reload')).toHaveCount(0);
  expect(await savedTitles(page)).toEqual([...seededTasks.map(({ title }) => title), 'Laptop']);
});

test('a save that fails before reaching the server drops the changes behind it, with a notice', async ({
  browser,
}) => {
  const page = await openSeededBoard(browser, 'dropped');
  const release = await holdNextSave(page, (route) => route.abort('connectionreset'));
  await start(page, 'Alpha');
  await addTask(page, 'Never sent');
  await remove(page, 'Bravo');
  release();

  await expect(page.getByText(/Couldn't reach the sync server/)).toBeVisible();
  await expect(task(page, 'Never sent')).toHaveCount(0);
  await expect(task(page, 'Bravo')).toBeVisible();
  await expect(card(page, 'Alpha').getByRole('button', { name: 'start ›' })).toBeVisible();
  expect((await savedBoard(page)).tasks).toEqual(seededTasks);
});

test('a save whose answer is lost still saves the changes behind it', async ({ browser }) => {
  const page = await openSeededBoard(browser, 'lost-answer');
  const release = await holdNextSave(page, async (route) => {
    await route.fetch();
    await route.abort('connectionreset');
  });
  await addTask(page, 'First add');
  await addTask(page, 'Second add');
  await start(page, 'Second add');
  release();

  await expect
    .poll(async () => (await savedBoard(page)).tasks.slice(5))
    .toEqual([
      { id: 6, title: 'First add', desc: '', status: 'backlog' },
      { id: 7, title: 'Second add', desc: '', status: 'progress' },
    ]);
  await expect(task(page, 'Second add')).toBeVisible();
  await expect(card(page, 'Second add').getByRole('button', { name: 'done ›' })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test('changes from the session window save with the board changes waiting beside them', async ({
  browser,
}) => {
  const page = await openSeededBoard(browser, 'session-window');
  await page.clock.install();
  const saves = countSaves(page);
  const release = await holdNextSave(page);
  await start(page, 'Alpha');
  // Picking a backlog task for a session starts it, and the session window can finish it.
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByLabel("what's it for?").selectOption({ label: 'Bravo' });
  await page.getByRole('button', { name: '15 min', exact: true }).click();
  await page.getByRole('button', { name: 'start · 15 min' }).click();
  await page.clock.runFor(15 * 60_000 + 1_000);
  await page.getByRole('button', { name: 'mark it done' }).click();
  await expect(page.getByText('“Bravo” is done!')).toBeVisible();
  await page.getByRole('button', { name: 'save it for later' }).click();
  await remove(page, 'Charlie');
  release();

  const expected = seededTasks
    .filter(({ title }) => title !== 'Charlie')
    .map((saved) => ({
      ...saved,
      status: { Alpha: 'progress', Bravo: 'done' }[saved.title] ?? saved.status,
    }));
  await expect.poll(async () => (await savedBoard(page)).tasks).toEqual(expected);
  await expect(notice(page)).toHaveCount(0);
  expect(saves).toHaveLength(2);
  await page.reload();
  await expect(card(page, 'Bravo').getByRole('button', { name: '‹ back' })).toBeVisible();
  await expect(task(page, 'Charlie')).toHaveCount(0);
});

test('a session that ends while changes wait shows what was really saved', async ({ browser }) => {
  const email = newEmail('ended');
  const page = await openDevice(browser);
  await signUp(page, email);
  await saveElsewhere(page, () => seededTasks);
  await page.reload();
  await expect(task(page, 'Echo')).toBeVisible();

  const release = await holdNextSave(page);
  await start(page, 'Alpha');
  await remove(page, 'Bravo');
  await page.request.post('/api/auth/sign-out', {
    headers: { origin: new URL(page.url()).origin },
  });
  release();

  await expect(googleButton(page)).toBeVisible();
  await expect(task(page, 'Bravo')).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });
  await signIn(page, email);
  await expect(task(page, 'Bravo')).toBeVisible();
  await expect(card(page, 'Alpha').getByRole('button', { name: 'start ›' })).toBeVisible();
  expect((await savedBoard(page)).tasks).toEqual(seededTasks);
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
const shelfNames = (page) =>
  page
    .locator('section')
    .filter({ hasText: 'my shelf' })
    .getByRole('img')
    .evaluateAll((images) => images.map((image) => image.alt));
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
  await second.getByRole('button', { name: 'sign out' }).click();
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
  await expect(page.getByText(/synced as/)).toBeVisible();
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
  await page.getByRole('button', { name: 'sign out' }).click();
  await expect.poll(() => savedCollection(page)).toBe(401);
  await signUp(page, newEmail('visitor'));
  await expect.poll(async () => (await savedCollection(page)).displayed).not.toBeNull();
  expect((await savedCollection(page)).figures).not.toHaveProperty('ny-secret');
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

const accountSaves = (page) =>
  page.evaluate(() =>
    Object.keys(localStorage)
      .filter((key) => key.startsWith('focus-friends-account:'))
      .map((key) => localStorage.getItem(key))
      .join(),
  );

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
  await expect(laptop.getByRole('button', { name: 'add a task' })).toHaveCount(0);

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

  await page.getByRole('button', { name: 'sign out' }).click();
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
  await expect(page.getByRole('button', { name: 'add a task' })).toHaveCount(0);
  await expect(googleButton(page)).toHaveCount(0);

  // A box earned meanwhile stays with the account.
  await page.clock.install();
  await page.getByRole('button', { name: 'start session', exact: true }).click();
  await page.getByRole('button', { name: 'or try a 10-second peek' }).click();
  await page.clock.runFor(11_000);
  await page.clock.resume();
  await page.getByRole('button', { name: 'save it for later' }).click();
  expect(await accountSaves(page)).toContain('Account errand');
  expect((await savedCollection(page)).waiting).toBe(1);
  const failedChecks = checks;
  await page.waitForTimeout(1_000);
  expect(checks).toBe(failedChecks);

  failing = false;
  await page.getByRole('button', { name: 'try again' }).click();
  await expect(page.getByText(/synced as/)).toBeVisible();
  await expect.poll(async () => (await savedCollection(page)).waiting).toBe(2);
  await addTask(page, 'Editable again');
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
  await page.getByRole('button', { name: 'sign out' }).click();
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

  await laptop.getByRole('button', { name: 'sign out' }).click();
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

  await laptop.getByRole('button', { name: 'sign out' }).click();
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
  await page.getByRole('button', { name: 'sign out' }).click();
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
  await phone.getByRole('button', { name: 'II' }).click();
  await expect(laptop.locator('header')).toContainText('paused');
  await laptop.getByRole('button', { name: '▶' }).click();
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
  await laptop.getByRole('button', { name: 'II' }).click();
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
  await phone.getByRole('button', { name: 'sign out' }).click();
  await expect(googleButton(phone)).toBeVisible();
  await phone.getByTitle('end session').click();
  await comeBack(laptop);
  await expect(laptop.getByTitle('end session')).toBeVisible();
});
