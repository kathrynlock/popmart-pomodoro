import { defineConfig } from 'cf/config';

// The signed-out app on its own, kept as the fallback for focus.katelock.com. Nothing deploys it
// automatically; server/void.config.ts has the live site's settings.
export default defineConfig({
  worker: {
    name: 'popmart-pomodoro',
    compatibilityDate: '2026-07-10',
    compatibilityFlags: ['nodejs_compat'],
    workersDev: true,
    previewUrls: true,
    observability: { enabled: true },
    assets: { notFoundHandling: 'single-page-application' },
  },
});
