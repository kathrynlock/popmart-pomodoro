import { generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { connect } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { defineConfig } from '@playwright/test';

// The tests run against a production build, served the way Cloudflare does: it starts sooner than the
// dev server, loads faster and is what people use.
const builtApp = 'http://127.0.0.1:5196';
// PREVIEW_URL points the preview project at a running app instead, such as the dev server while you
// change code. That server needs the same `env` as the one below.
const { PREVIEW_URL } = process.env;

// One browser run peaks near 2.4 GB, so a second one, from any checkout, waits for the first. A
// run's port is its lock. Workers load this file too, once the run has its port, and so does knip.
async function portInUse() {
  const socket = connect(5196, '127.0.0.1');
  const open = await once(socket, 'connect').then(
    () => true,
    () => false,
  );
  socket.destroy();
  return open;
}
const live = /--project[= ]live\b/.test(process.argv.join(' '));
const startsRun = !live && /playwright/.test(process.argv[1]) && !process.env.TEST_WORKER_INDEX;
if (startsRun && !PREVIEW_URL) {
  const giveUp = Date.now() + 8 * 60_000;
  while (await portInUse()) {
    if (Date.now() > giveUp) {
      throw new Error('Port 5196 is still in use. See what has it: lsof -i :5196');
    }
    console.log('Another browser run has port 5196. Waiting for it to finish.');
    await sleep(10_000);
  }
}

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const testAuth = {
  AUTH_GOOGLE_CLIENT_ID: 'test-client-id',
  AUTH_GOOGLE_CLIENT_SECRET: 'test-client-secret',
  TEST_PASSWORD_SIGN_IN: '1',
  VAPID_PRIVATE_KEY: JSON.stringify(privateKey.export({ format: 'jwk' })),
};

export default defineConfig({
  testDir: './tests',
  // Every test uses its own browser context and account, so tests in one file can overlap.
  fullyParallel: true,
  // Half the cores, except in CI, where nothing else needs them.
  workers: process.env.CI ? '100%' : undefined,
  outputDir: './node_modules/.cache/playwright',
  use: { reducedMotion: 'reduce' },
  projects: [
    {
      name: 'preview',
      testMatch: ['app.spec.mjs', 'images.spec.mjs', 'sync.spec.mjs'],
      // Tests can't answer requests that go through a service worker.
      use: { baseURL: PREVIEW_URL ?? builtApp, serviceWorkers: 'block' },
    },
    // These need the production build, so not with PREVIEW_URL.
    ...(PREVIEW_URL
      ? []
      : [{ name: 'offline', testMatch: 'offline.spec.mjs', use: { baseURL: builtApp } }]),
    // The site people use, after each deploy. It runs only when named, which workers can't see, and
    // starts no server.
    ...(live || process.env.TEST_WORKER_INDEX
      ? [
          {
            name: 'live',
            testMatch: 'live.spec.mjs',
            use: { baseURL: 'https://focus.katelock.com' },
          },
        ]
      : []),
  ],
  webServer:
    live || PREVIEW_URL
      ? undefined
      : {
          command:
            'vp run build:void-preview && vp run void:preview db migrate && cd server && vp preview --host 127.0.0.1 --port 5196 --strictPort',
          url: builtApp,
          timeout: 180_000,
          env: { ...testAuth, BETTER_AUTH_SECRET: 'a-secret-for-the-local-test-server-only' },
        },
});
