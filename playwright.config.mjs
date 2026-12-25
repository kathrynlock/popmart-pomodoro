import { defineConfig } from '@playwright/test';

const staticApp = 'http://127.0.0.1:5198';
// PREVIEW_URL points the preview project at a running build instead of the dev server. That server
// needs the same `env` as the one below.
const previewApp = process.env.PREVIEW_URL ?? 'http://127.0.0.1:5197';

// Playwright starts every webServer, even one whose project isn't selected. When the command line
// names exactly one project, start only its server. Anything else starts both.
const flags = process.argv.join(' ').match(/--project(=\S+|( (?!-)\S+)+)/g) ?? [];
const only = flags.length === 1 ? /^--project[= ](static|preview)$/.exec(flags[0])?.[1] : undefined;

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
  ],
  webServer: process.env.PREVIEW_URL
    ? undefined
    : [
        {
          command: 'npm run dev -- --host 127.0.0.1 --port 5198 --strictPort',
          url: staticApp,
        },
        {
          command: 'npm run dev:void-preview -- --host 127.0.0.1 --port 5197 --strictPort',
          url: previewApp,
          timeout: 120_000,
          env: {
            AUTH_GOOGLE_CLIENT_ID: 'test-client-id',
            AUTH_GOOGLE_CLIENT_SECRET: 'test-client-secret',
            TEST_PASSWORD_SIGN_IN: '1',
          },
        },
      ].filter(({ url }) => !only || url === (only === 'static' ? staticApp : previewApp)),
});
