import { readFile } from 'node:fs/promises';
import http from 'node:http';
import { chromium, expect, test } from '@playwright/test';

// The service worker (public/sw.js) against a production build: vp exec playwright test --project=offline
// Playwright's routes see the worker's own requests, so they stand in for a slow network or a deploy.

const password = 'synthetic-password-123';
const newEmail = (label) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
const task = (page, title) => page.getByText(title, { exact: true });
const addButton = (page) => page.getByTitle('add a task').first();
const googleButton = (page) => page.getByRole('button', { name: 'Continue with Google' });
const startButton = (page) => page.getByRole('button', { name: 'start session', exact: true });
const isPage = (url) => url.pathname === '/';
const pageScript = (page) =>
  page.evaluate(() => document.querySelector('script[type=module]')?.getAttribute('src'));
const storedPage = (page) =>
  page.evaluate(
    async () => (await (await caches.match('/', { cacheName: 'page' }))?.text()) ?? null,
  );
const storedPaths = (page) =>
  page.evaluate(async () => {
    const paths = [];
    for (const name of await caches.keys()) {
      for (const request of await (await caches.open(name)).keys()) {
        paths.push(new URL(request.url).pathname);
      }
    }
    return paths;
  });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test.beforeEach(async ({ baseURL }) => {
  const up = await fetch(baseURL).then(
    (response) => response.ok,
    () => false,
  );
  test.skip(!up, 'Needs a production build: vp exec playwright test --project=offline');
});

const devices = [];
async function signOut(page) {
  await page.getByRole('button', { name: 'your account' }).click();
  await page.getByRole('button', { name: 'sign out' }).click();
}

test.afterEach(() => Promise.all(devices.splice(0).map((context) => context.close())));

// Opens the app once online, and waits until this device has stored it.
async function openDevice(browser, baseURL = test.info().project.use.baseURL, options, prepare) {
  const context = await browser.newContext({ baseURL, reducedMotion: 'reduce', ...options });
  devices.push(context);
  await prepare?.(context);
  const page = await context.newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'skip', exact: true }).click();
  await expect.poll(() => storedPage(page)).not.toBeNull();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  return page;
}

// Stands in for Google's page: signs the browser in, then returns to the app the way Google does.
async function signUp(page, email, action = 'sign-up') {
  await page.context().route('https://accounts.google.com/**', async (route) => {
    const { origin } = new URL(page.url());
    const response = await page.request.post(`/api/auth/${action}/email`, {
      headers: { origin },
      data: { email, name: 'Test', password },
    });
    expect(response.ok()).toBe(true);
    await route.fulfill({
      contentType: 'text/html',
      body: `<script>location.replace('${origin}/?google-sign-in')</script>`,
    });
  });
  const popup = page.waitForEvent('popup');
  await googleButton(page).click();
  await popup;
  // On a phone it's there but not shown.
  await expect(page.getByText('☁ synced')).toHaveCount(1);
}

// The account's board as Fate stored it on this device. That takes a moment after a change shows.
const storedBoard = (page) =>
  page.evaluate(async () => {
    const result = (request) =>
      new Promise((resolve, reject) => {
        request.addEventListener('success', () => resolve(request.result));
        request.addEventListener('error', () => reject(request.error));
      });
    const db = await result(indexedDB.open('focus-friends-boards'));
    const store = db.transaction('fate').objectStore('fate');
    const [keys, values] = await Promise.all([result(store.getAllKeys()), result(store.getAll())]);
    db.close();
    return JSON.stringify(values.filter((_, index) => String(keys[index]).includes('","cache')));
  });

async function addTask(page, title) {
  await addButton(page).click();
  await page.getByLabel('what needs doing?').fill(title);
  await page.getByRole('button', { name: 'add it' }).click();
  await expect(task(page, title)).toBeVisible();
}

// Answers the page the way a new deploy would: its script under a new name. `script` answers that
// name; by default with the real script.
async function deploy(page, version, { delayMs = 0, script } = {}) {
  const context = page.context();
  const real = await (await context.request.get('/')).text();
  const realScript = /\/assets\/index-[\w-]+\.js/.exec(real)[0];
  const name = realScript.replace('.js', `-${version}.js`);
  const body = real.replace(realScript, name);
  const scriptBody = await (await context.request.get(realScript)).body();
  await context.unroute(isPage);
  await context.route(isPage, async (route) => {
    await sleep(delayMs);
    await route.fulfill({ body, contentType: 'text/html; charset=utf-8' }).catch(() => {});
  });
  await context.route(
    (url) => url.pathname === name,
    script ?? ((route) => route.fulfill({ body: scriptBody, contentType: 'text/javascript' })),
  );
  return name;
}

test('a guest opens the board offline, keeps a task added offline, and keeps a running timer', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  await page.context().setOffline(true);
  await page.reload();
  await addTask(page, 'Offline errand');
  await page.reload();
  await expect(task(page, 'Offline errand')).toBeVisible();

  await page.clock.install();
  await startButton(page).click();
  // The timer's ticker worker loads from the stored files.
  const ticker = page.waitForEvent('worker');
  await page.getByRole('button', { name: /^start · \d+ min/ }).click();
  expect(await (await ticker).evaluate(() => typeof self.postMessage)).toBe('function');
  await page.clock.runFor(60_000);
  await page.reload();
  await page.clock.runFor(1_000);
  await expect(page.getByTitle('end session')).toBeVisible();
  await expect(page.locator('header')).toContainText(/1:0\d \/ \d+:00/);
});

test('signed in and offline, the board can be changed, and the changes sync when back online', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const email = newEmail('offline');
  await signUp(page, email);
  await addTask(page, 'Account errand');
  await expect.poll(() => storedBoard(page)).toContain('Account errand');
  const guestSave = () => page.evaluate(() => localStorage.getItem('focus-friends-state'));
  await expect.poll(guestSave).toContain('"account"');
  const before = await guestSave();

  await page.context().setOffline(true);
  await page.reload();
  await expect(page.getByText(/Couldn't reach the sync server/)).toBeVisible();
  await expect(task(page, 'Account errand')).toBeVisible();
  await expect(googleButton(page)).toHaveCount(0);
  await addTask(page, 'Added offline');
  await page.reload();
  await expect(task(page, 'Added offline')).toBeVisible();
  expect(await guestSave()).toBe(before);

  await page.context().setOffline(false);
  await expect(page.getByText('☁ synced')).toBeVisible();
  await addTask(page, 'Back online');
  // Another device gets everything.
  const other = await openDevice(browser);
  await signUp(other, email, 'sign-in');
  for (const title of ['Account errand', 'Added offline', 'Back online']) {
    await expect(task(other, title)).toHaveCount(1);
  }
  expect(await guestSave()).toBe(before);
});

const storedPictures = async (page) =>
  (await storedPaths(page)).filter((path) => path.startsWith('/figures/')).toSorted();
const picturesOf = (...names) =>
  names.flatMap((name) => [`${name}.lg.webp`, `${name}.sm.webp`]).toSorted();
const starterPictures = (page) =>
  page
    .locator('section')
    .filter({ hasText: 'my shelf' })
    .locator('img')
    .evaluateAll((images) =>
      images.map(({ src }) => new URL(src).pathname.replace('.sm.webp', '')),
    );

test('a task added offline survives the page closing at that moment', async ({ browser }) => {
  const page = await openDevice(browser);
  const email = newEmail('closing');
  await signUp(page, email);
  await addTask(page, 'Account errand');
  await expect.poll(() => storedBoard(page)).toContain('Account errand');
  await page.context().setOffline(true);
  let requests = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/fate') requests++;
  });
  await page.reload();
  await expect(task(page, 'Account errand')).toBeVisible();
  await addButton(page).click();
  // Opening the app offline asks for the board a few times, not over and over.
  expect(requests).toBeLessThan(10);
  await page.getByLabel('what needs doing?').fill('Last second');
  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'add it' }).evaluate((button) => {
    button.click();
    location.reload();
  });
  await reloaded;
  await expect(task(page, 'Last second')).toHaveCount(1);

  await page.context().setOffline(false);
  const other = await openDevice(browser);
  await signUp(other, email, 'sign-in');
  await expect(task(other, 'Last second')).toHaveCount(1);
  const unstored = () =>
    page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith('focus-friends-account:'))
        .flatMap((key) => JSON.parse(localStorage.getItem(key)).unstored ?? []),
    );
  await expect.poll(unstored).toEqual([]);
});

test('the figures you own show their pictures offline', async ({ browser }) => {
  const page = await openDevice(browser);
  const starters = await starterPictures(page);
  expect(starters).toHaveLength(2);
  await expect.poll(() => storedPictures(page)).toEqual(picturesOf(...starters));

  await page.context().setOffline(true);
  await page.reload();
  const loaded = (images) =>
    images.evaluateAll((all) => all.every((image) => image.complete && image.naturalWidth > 0));
  const shelf = page.locator('section').filter({ hasText: 'my shelf' });
  await expect(shelf.locator('img')).toHaveCount(2);
  await expect.poll(() => loaded(shelf.locator('img'))).toBe(true);
  await shelf.getByRole('button', { name: 'Genesis' }).click();
  const hero = page.locator(`img[src="${starters[0]}.lg.webp"]`);
  await expect(hero.first()).toBeVisible();
  await expect.poll(() => loaded(hero)).toBe(true);
});

test('signing out removes the pictures of the account’s figures', async ({ browser }) => {
  const page = await openDevice(browser);
  const starters = await starterPictures(page);
  await signUp(page, newEmail('pictures'));
  const added = await page.request.post('/api/collection', {
    data: { boxes: [{ color: 0, figure: 'ny-bamboo', id: crypto.randomUUID() }] },
  });
  expect(added.ok()).toBe(true);
  await page.reload();
  await expect.poll(async () => (await storedPictures(page)).length).toBe(6);
  await signOut(page);
  await expect.poll(() => storedPictures(page)).toEqual(picturesOf(...starters));
});

test('after signing out, opening offline shows nothing from the account', async ({ browser }) => {
  const page = await openDevice(browser);
  await signUp(page, newEmail('signed-out'));
  await addTask(page, 'Private errand');
  await page.reload();
  await expect(task(page, 'Private errand')).toBeVisible();
  await signOut(page);
  await expect(googleButton(page)).toBeVisible();

  await page.context().setOffline(true);
  await page.reload();
  await expect(addButton(page)).toBeVisible();
  await expect(task(page, 'Private errand')).toHaveCount(0);
  await expect(page.getByText(/☁ synced|Couldn't reach/)).toHaveCount(0);
});

test('a deploy shows on the same visit, or on the next one when the network is slow', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const v1 = await deploy(page, 'v1');
  await page.reload();
  expect(await pageScript(page)).toBe(v1);
  await expect(startButton(page)).toBeVisible();
  await expect.poll(() => storedPage(page)).toContain(v1);

  // Slower than the worker waits: this visit opens the stored page, and stores the new one.
  const v2 = await deploy(page, 'v2', { delayMs: 1_500 });
  await page.reload();
  expect(await pageScript(page)).toBe(v1);
  await expect(startButton(page)).toBeVisible();
  await expect.poll(() => storedPage(page)).toContain(v2);
  await page.reload();
  expect(await pageScript(page)).toBe(v2);
  await expect(startButton(page)).toBeVisible();
});

test('a tab still on the last version keeps its files, and a half-stored deploy never shows', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const v1 = await deploy(page, 'v1');
  await page.reload();
  await expect.poll(() => storedPage(page)).toContain(v1);
  const oldTab = await page.context().newPage();
  await oldTab.goto('/');
  expect(await pageScript(oldTab)).toBe(v1);

  const v2 = await deploy(page, 'v2');
  await page.reload();
  await expect.poll(() => storedPage(page)).toContain(v2);
  // The new deploy no longer has v1's script. The old tab still gets it.
  await page.context().route(
    (url) => url.pathname === v1,
    (route) => route.fulfill({ status: 404 }),
  );
  const fetchStatus = (path) => oldTab.evaluate((p) => fetch(p).then((r) => r.status), path);
  expect(await fetchStatus(v1)).toBe(200);

  // A deploy whose script comes back as the app's page, or not at all, is never stored or shown.
  for (const [version, script] of [
    ['v3', (route) => route.fulfill({ body: '<!doctype html>', contentType: 'text/html' })],
    ['v4', (route) => route.abort()],
  ]) {
    const name = await deploy(page, version, { delayMs: 1_500, script });
    await page.reload();
    await expect(startButton(page)).toBeVisible();
    await sleep(1_800);
    expect(await storedPage(page)).toContain(v2);
    expect(await storedPaths(page)).not.toContain(name);
  }
  await page.reload();
  expect(await pageScript(page)).toBe(v2);
  await expect(startButton(page)).toBeVisible();
});

test('only the page at /, /assets/ and /figures/ go through the worker', async ({ browser }) => {
  const page = await openDevice(browser);
  const fromWorker = [];
  page.on('response', (response) => {
    if (response.fromServiceWorker()) fromWorker.push(new URL(response.url()).pathname);
  });
  for (const path of [
    '/privacy',
    '/terms',
    '/api/auth/callback/google?state=x&code=y',
    '/shelf-image/1',
  ]) {
    const response = await page.goto(path);
    expect(response.fromServiceWorker(), path).toBe(false);
  }
  // A shared shelf link that doesn't exist redirects to the app. The worker passes it on untouched.
  const shelf = (await page.goto('/shelf/1')).request().redirectedFrom();
  expect(new URL(shelf.url()).pathname).toBe('/shelf/1');
  expect((await shelf.response()).fromServiceWorker()).toBe(false);
  await expect(startButton(page)).toBeVisible();
  await page.evaluate(() =>
    Promise.all(['/api/auth/get-session', '/fate-live'].map((path) => fetch(path))),
  );
  expect(fromWorker.filter((path) => !/^\/$|^\/(assets|figures)\//.test(path))).toEqual([]);
  expect(fromWorker).toContain('/');
  for (const path of await storedPaths(page)) expect(path).toMatch(/^\/$|^\/(assets|figures)\//);
});

test('an error page or redirect is never stored, and a full cache falls back to the network', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const stored = await storedPage(page);
  const context = page.context();
  await context.route(isPage, (route) => route.fulfill({ status: 503, body: 'down for a moment' }));
  await page.reload();
  await expect(startButton(page)).toBeVisible();
  await context.unroute(isPage);
  await context.route(isPage, (route) =>
    route.fulfill({ status: 302, headers: { location: '/privacy' } }),
  );
  await page.goto('/');
  await expect(page).toHaveURL(/\/privacy$/);
  await context.unroute(isPage);
  expect(await storedPage(page)).toBe(stored);

  // A stored page whose files are gone gets them from the network.
  await page.goto('/');
  await page.evaluate(() => caches.delete('files'));
  await page.reload();
  await expect(startButton(page)).toBeVisible();

  // No room to store anything: the app still opens from the network, and nothing half-stored shows.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Storage.overrideQuotaForOrigin', {
    origin: new URL(page.url()).origin,
    quotaSize: 1,
  });
  await page.evaluate(async () => {
    for (const name of await caches.keys()) await caches.delete(name);
  });
  await page.reload();
  await expect(startButton(page)).toBeVisible();
  await sleep(500);
  expect(await storedPage(page)).toBeNull();
  await page.reload();
  await expect(startButton(page)).toBeVisible();
});

test('when requests are never answered, the stored page opens after a short wait', async ({
  browser,
}) => {
  const page = await openDevice(browser);
  const { origin } = new URL(page.url());
  // Other sites fail at once: a hanging Google Fonts stylesheet holds up the paint with or without
  // the worker.
  await page
    .context()
    .route('**/*', (route) =>
      new URL(route.request().url()).origin === origin ? undefined : route.abort(),
    );
  const start = Date.now();
  await page.reload({ waitUntil: 'commit' });
  await expect(startButton(page)).toBeVisible();
  expect(Date.now() - start).toBeLessThan(2_000);
  await page.context().unrouteAll({ behavior: 'ignoreErrors' });
});

test('/sw.js is always rechecked, and the switch-off removes the worker within two visits', async ({
  browser,
  baseURL,
}) => {
  const swHeaders = (await fetch(`${baseURL}/sw.js`)).headers;
  expect(swHeaders.get('cache-control')).toBe('no-cache');

  // The browser fetches sw.js itself, out of Playwright's reach, so a proxy stands in for the deploy.
  const switchOff = await readFile(new URL('../scripts/sw-off.js', import.meta.url));
  let off = false;
  const proxy = http.createServer((request, response) => {
    if (off && request.url === '/sw.js') {
      response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-cache' });
      return response.end(switchOff);
    }
    const upstream = http.request(
      `${baseURL}${request.url}`,
      { method: request.method, headers: request.headers },
      (answer) => {
        response.writeHead(answer.statusCode, answer.headers);
        answer.pipe(response);
      },
    );
    request.pipe(upstream);
  });
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  try {
    const page = await openDevice(browser, `http://127.0.0.1:${proxy.address().port}`);
    // The page itself stores pictures, sometimes just after the clean-up. Without the worker nothing
    // shows them, so what counts is that no page or file of the app is left.
    const storedApp = async () =>
      (await storedPaths(page)).filter((path) => !path.startsWith('/figures/'));
    expect(await storedApp()).not.toEqual([]);
    off = true;
    // Now and then the browser takes a second visit to pick up the new file.
    await expect(async () => {
      await page.reload();
      await expect.poll(storedApp, { timeout: 3_000 }).toEqual([]);
    }).toPass({ timeout: 12_000 });
    // Chrome keeps the registration while the page registers it, but its worker answers nothing.
    for (let visit = 0; visit < 2; visit++) {
      const response = await page.reload();
      expect(response.fromServiceWorker()).toBe(false);
      await expect(startButton(page)).toBeVisible();
    }
    expect(await storedApp()).toEqual([]);
  } finally {
    proxy.closeAllConnections();
    proxy.close();
  }
});

// Test browsers can't reach a push service, so this stands in for the one a phone would use.
const usePushService = (context) =>
  context.addInitScript(() => {
    const read = () => JSON.parse(localStorage.getItem('test-push') ?? 'null');
    const subscription = (saved) =>
      saved && {
        endpoint: saved.endpoint,
        toJSON: () => saved,
        unsubscribe: async () => localStorage.removeItem('test-push'),
      };
    PushManager.prototype.getSubscription = async () => subscription(read());
    PushManager.prototype.subscribe = async ({ applicationServerKey, userVisibleOnly }) => {
      if (applicationServerKey.length !== 87 || !userVisibleOnly) throw new Error('Refused');
      const saved = {
        endpoint: `https://fcm.googleapis.com/fcm/send/${crypto.randomUUID()}`,
        keys: {
          auth: 'BTBZMqHH6r4Tts7J_aSIgg',
          p256dh:
            'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
        },
      };
      localStorage.setItem('test-push', JSON.stringify(saved));
      return subscription(saved);
    };
  });
const android = {
  hasTouch: true,
  isMobile: true,
  permissions: ['notifications'],
  userAgent:
    'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/150.0.0.0 Mobile Safari/537.36',
  viewport: { width: 390, height: 844 },
};

test('a signed-in phone can turn on alerts, and shows one the server sends', async () => {
  // The smaller browser other tests use always blocks notifications.
  const browser = await chromium.launch({ channel: 'chromium' });
  const page = await openDevice(browser, undefined, android, usePushService);
  const options = async () => {
    await startButton(page).click();
    return page.getByRole('button', { name: /notification (on|off)/ });
  };
  // The server times these alerts, so they need an account.
  await expect(await options()).toHaveCount(0);
  await page.reload();
  await signUp(page, newEmail('phone-alerts'));

  const sent = (method) =>
    page.waitForResponse(
      (response) =>
        response.url().endsWith('/api/alerts') && response.request().method() === method,
    );
  const toggle = await options();
  const [added] = await Promise.all([sent('POST'), toggle.click()]);
  expect(added.status()).toBe(204);
  await expect(toggle).toHaveText(/notification on/);
  // Opening the app again says so again, because a browser can replace its subscription.
  expect((await Promise.all([sent('POST'), page.reload()]))[0].status()).toBe(204);

  const devtools = await page.context().newCDPSession(page);
  const registration = new Promise((resolve) =>
    devtools.on('ServiceWorker.workerRegistrationUpdated', ({ registrations: [first] }) =>
      resolve(first.registrationId),
    ),
  );
  await devtools.send('ServiceWorker.enable');
  await devtools.send('ServiceWorker.deliverPushMessage', {
    data: JSON.stringify({ title: "time's up!", body: 'your blind box is ready to open' }),
    origin: new URL(page.url()).origin,
    registrationId: await registration,
  });
  const shown = () =>
    page.evaluate(async () =>
      (await (await navigator.serviceWorker.ready).getNotifications()).map(({ title }) => title),
    );
  await expect.poll(shown).toEqual(["time's up!"]);

  const [removed] = await Promise.all([sent('DELETE'), (await options()).click()]);
  expect(removed.status()).toBe(204);
  await browser.close();
});

test('alerts go only to real push services, for a signed-in person', async ({ browser }) => {
  const page = await openDevice(browser);
  const keys = { auth: 'a'.repeat(22), p256dh: 'b'.repeat(87) };
  const add = async (endpoint) =>
    (await page.request.post('/api/alerts', { data: { endpoint, keys } })).status();
  expect(await add('https://fcm.googleapis.com/fcm/send/abc')).toBe(401);
  await signUp(page, newEmail('alert-address'));
  expect(await add('https://example.com/abc')).toBe(400);
  expect(await add('https://fcm.googleapis.com/fcm/send/abc')).toBe(204);
});

test('browsers keep the app’s files, but never the answer for a missing one', async ({
  request,
}) => {
  const [script] = (await (await request.get('/')).text()).match(/\/assets\/index-[^"]+\.js/);
  expect((await request.get(script)).headers()['cache-control']).toContain('immutable');
  // During a deploy, a new page can ask for its files a moment before they're there.
  const missing = await request.get('/assets/index-missing1.js');
  expect(missing.status()).toBe(404);
  expect(missing.headers()['cache-control'] ?? 'no-store').toBe('no-store');
});
