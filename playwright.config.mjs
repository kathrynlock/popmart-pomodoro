import { generateKeyPairSync } from 'node:crypto';
import { once } from 'node:events';
import { connect } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { defineConfig } from '@playwright/test';

const staticApp = 'http://127.0.0.1:5198';
// The service worker only runs in a production build, so this project builds the app and serves it
// the way Cloudflare does. It runs only when named: vp exec playwright test --project=offline
const offlineApp = 'http://127.0.0.1:5196';
// PREVIEW_URL points the preview project at a running build instead of the dev server. That server
// needs the same `env` as the one below.
const previewApp = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5197';

// Playwright starts every webServer, even one whose project isn't selected. When the command line
// names exactly one project, start only its server. Anything else starts the two dev servers.
const flags = process.argv.join(' ').match(/--project(=\S+|( (?!-)\S+)+)/g) ?? [];
const only =
  flags.length === 1
    ? /^--project[= ](static|preview|offline|live)$/.exec(flags[0])?.[1]
    : undefined;
// One browser run peaks near 2.4 GB, so a second one, from any checkout, waits for the first. A
// run's ports are its lock. Workers load this file too, once the run has its ports, and so does knip.
async function portInUse() {
  for (const port of [5196, 5197, 5198]) {
    const socket = connect(port, '127.0.0.1');
    const open = await once(socket, 'connect').then(
      () => true,
      () => false,
    );
    socket.destroy();
    if (open) return port;
  }
  return null;
}
const startsRun =
  only !== 'live' && /playwright/.test(process.argv[1]) && !process.env.TEST_WORKER_INDEX;
if (startsRun && !process.env.PREVIEW_URL) {
  const giveUp = Date.now() + 8 * 60_000;
  for (let port = await portInUse(); port; port = await portInUse()) {
    if (Date.now() > giveUp) {
      throw new Error(`Port ${port} is still in use. See what has it: lsof -i :${port}`);
    }
    console.log(`Another browser run has port ${port}. Waiting for it to finish.`);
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
  outputDir: './node_modules/.cache/playwright',
  use: { reducedMotion: 'reduce' },
  projects: [
    { name: 'static', testMatch: ['app.spec.mjs', 'images.spec.mjs'], use: { baseURL: staticApp } },
    {
      name: 'preview',
      testMatch: ['app.spec.mjs', 'sync.spec.mjs'],
      use: { baseURL: previewApp },
    },
    { name: 'offline', testMatch: 'offline.spec.mjs', use: { baseURL: offlineApp } },
    // The site people use, after each deploy. It runs only when named, which workers can't see, and
    // starts no server.
    ...(only === 'live' || process.env.TEST_WORKER_INDEX
      ? [
          {
            name: 'live',
            testMatch: 'live.spec.mjs',
            use: { baseURL: 'https://focus.katelock.com' },
          },
        ]
      : []),
  ],
  webServer: process.env.PREVIEW_URL
    ? undefined
    : [
        {
          name: 'static',
          command: 'vp run dev --host 127.0.0.1 --port 5198 --strictPort',
          url: staticApp,
        },
        {
          name: 'preview',
          command: 'vp run dev:void-preview --host 127.0.0.1 --port 5197 --strictPort',
          url: previewApp,
          timeout: 120_000,
          env: testAuth,
        },
        {
          name: 'offline',
          command:
            'vp run build:void-preview && vp run void:preview db migrate && cd server && vp preview --host 127.0.0.1 --port 5196 --strictPort',
          url: offlineApp,
          timeout: 180_000,
          env: { ...testAuth, BETTER_AUTH_SECRET: 'a-secret-for-the-local-test-server-only' },
        },
      ].filter(({ name }) => (only ? name === only : name !== 'offline')),
});
