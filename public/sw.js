// Lets the app open when the connection is slow or gone. It answers only three kinds of
// request: opening the page at "/", the hashed files under /assets/, and the pictures under /figures/
// that the page stored. Everything else, including /api, /fate, /fate-live, sign-in, /shelf, /privacy
// and /terms, goes to the network as if this file weren't here. It also shows the alert the server sends a phone when the timer ends.
//
// Opening the page asks the network first, so a new deploy shows on the same visit. The copy stored
// on this device is shown only if the network fails or takes longer than WAIT_MS; the visit then
// stores the newest page for next time. A page is stored only once every file it needs is stored,
// so a stored page always opens. To switch this off, deploy scripts/sw-off.js as public/sw.js.
const PAGE = 'page';
const FILES = 'files';
// Filled and emptied by server/client/useOfflinePictures.ts.
const PICTURES = 'pictures';
// Long enough for the page's one round trip on a normal connection, short enough that a slow one
// still opens at once.
const WAIT_MS = 300;

self.addEventListener('install', (event) => {
  void self.skipWaiting();
  event.waitUntil(
    fetch('/', { cache: 'no-cache' })
      .then(store)
      .catch(() => undefined),
  );
});

// No navigation preload: Chrome would send every navigation this worker passes on twice, including
// the one-time sign-in callback.
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate' && url.pathname === '/') event.respondWith(openPage(event));
  else if (url.pathname.startsWith('/assets/')) event.respondWith(file(request));
  else if (url.pathname.startsWith('/figures/')) event.respondWith(picture(event));
});

async function openPage(event) {
  const fresh = fetch(event.request);
  const copy = fresh.then((response) => response.clone());
  event.waitUntil(copy.then(store).catch(() => undefined));
  const stored = await caches.match('/', { cacheName: PAGE }).catch(() => undefined);
  if (!stored) return fresh;
  // An error page from the server is no newer version: the stored page is better.
  const answer = fresh.then((response) =>
    response.ok || response.type === 'opaqueredirect' ? response : stored,
  );
  const late = new Promise((resolve) => setTimeout(resolve, WAIT_MS, stored));
  return Promise.race([answer, late]).catch(() => stored);
}

// A missing file gets an error or, from some hosts, the app's page, so only a real file is kept.
const isFile = (response) =>
  response.ok && !response.headers.get('content-type')?.includes('text/html');

async function file(request) {
  const stored = await caches.match(request, { cacheName: FILES }).catch(() => undefined);
  return stored ?? fetch(request);
}

// A picture can change without a new name, so showing a stored one also checks for a newer one.
async function picture(event) {
  const { request } = event;
  const stored = await caches.match(request, { cacheName: PICTURES }).catch(() => undefined);
  if (!stored) return fetch(request);
  const etag = stored.headers.get('etag');
  event.waitUntil(
    fetch(request)
      .then(async (fresh) => {
        if (!isFile(fresh) || fresh.headers.get('etag') === etag) return;
        await (await caches.open(PICTURES)).put(request, fresh);
      })
      .catch(() => undefined),
  );
  return stored;
}

// The page names its script and styles, and those name the fonts, images and scripts loaded later.
const named = (text) =>
  [...text.matchAll(/(?:assets\/|\.\/)([\w.-]+\.(?:js|css|woff2|png|webp|svg|jpg))/g)].map(
    ([, name]) => `/assets/${name}`,
  );

// Every file a page needs, from the files already stored. With `fetchMissing`, stores the ones that
// aren't, and returns nothing if one can't be stored.
async function filesOf(page, files, fetchMissing) {
  const needed = new Set();
  const queue = named(page);
  while (queue.length) {
    const path = queue.pop();
    if (needed.has(path)) continue;
    needed.add(path);
    let stored = await files.match(path);
    if (!stored && fetchMissing) {
      const fetched = await fetch(path);
      if (!isFile(fetched)) return undefined;
      await files.put(path, fetched.clone());
      stored = fetched;
    }
    if (stored && /\.(js|css)$/.test(path)) queue.push(...named(await stored.text()));
  }
  return needed;
}

async function store(response) {
  if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) return;
  const page = await response.text();
  const pages = await caches.open(PAGE);
  const oldPage = await (await pages.match('/'))?.text();
  if (oldPage === page) return;
  const files = await caches.open(FILES);
  const needed = await filesOf(page, files, true);
  if (!needed) return;
  // A tab still open on the page this replaces may load its files later, so keep them too.
  const kept = oldPage ? await filesOf(oldPage, files, false) : new Set();
  await pages.put(
    '/',
    new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }),
  );
  for (const request of await files.keys()) {
    const path = new URL(request.url).pathname;
    if (!needed.has(path) && !kept.has(path)) await files.delete(request);
  }
}

// iPhones stop delivering alerts to an app that gets one and doesn't show it, so this always does.
self.addEventListener('push', (event) => {
  const { title, body } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icon-192.png',
      tag: 'focus-friends-timer',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window' }).then(([open]) => open?.focus() ?? openApp()),
  );
});
const openApp = () => self.clients.openWindow('/');
