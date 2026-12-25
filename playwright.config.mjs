import { generateKeyPairSync } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const staticApp = 'http://127.0.0.1:5198';
// The service worker only runs in a production build, so this project builds the app and serves it
// the way Cloudflare does. It runs only when named: npx playwright test --project=offline
const offlineApp = 'http://127.0.0.1:5196';
// PREVIEW_URL points the preview project at a running build instead of the dev server. That server
// needs the same `env` as the one below.
const previewApp = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5197';

// Playwright starts every webServer, even one whose project isn't selected. When the command line
// names exactly one project, start only its server. Anything else starts the two dev servers.
const flags = process.argv.join(' ').match(/--project(=\S+|( (?!-)\S+)+)/g) ?? [];
const only =
  flags.length === 1 ? /^--project[= ](static|preview|offline)$/.exec(flags[0])?.[1] : undefined;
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
  ],
  webServer: process.env.PREVIEW_URL
    ? undefined
    : [
        {
          name: 'static',
          command: 'npm run dev -- --host 127.0.0.1 --port 5198 --strictPort',
          url: staticApp,
        },
        {
          name: 'preview',
          command: 'npm run dev:void-preview -- --host 127.0.0.1 --port 5197 --strictPort',
          url: previewApp,
          timeout: 120_000,
          env: testAuth,
        },
        {
          name: 'offline',
          command:
            'npm run build:void-preview && npm run void:preview -- db migrate && cd server && npm exec --yes --package=node@24.22.3 -- ../node_modules/.bin/vp preview --host 127.0.0.1 --port 5196 --strictPort',
          url: offlineApp,
          timeout: 180_000,
          env: { ...testAuth, BETTER_AUTH_SECRET: 'a-secret-for-the-local-test-server-only' },
        },
      ].filter(({ name }) => (only ? name === only : name !== 'offline')),
});
