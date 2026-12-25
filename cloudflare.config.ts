import { defineConfig } from 'cf/config';

// The signed-out app on its own, which pull request previews show. The Worker's main address
// redirects to the live site (old-address/), so don't deploy this one. server/void.config.ts has the
// live site's settings.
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
