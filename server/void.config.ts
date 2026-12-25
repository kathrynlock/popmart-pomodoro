import { defineConfig } from 'void/config';

// The browser tests can't sign in to Google, so their dev server also accepts passwords.
const testing = process.env.TEST_PASSWORD_SIGN_IN === '1';

export default defineConfig({
  auth: { providers: testing ? ['google', 'email'] : ['google'] },
  database: { readReplication: false },
  inference: {
    appType: 'void',
    build: '../node_modules/.bin/vp build',
    // Void finds the live stream's Durable Object by scanning these folders for `void/live`.
    scanDirs: ['routes', 'fate'],
  },
  worker: {
    compatibility_date: '2026-07-10',
    compatibility_flags: ['nodejs_compat'],
  },
  cloudflare: {
    name: 'popmart-pomodoro-void-preview',
    workers_dev: true,
    preview_urls: true,
    routes: [],
    observability: { enabled: true },
  },
});
