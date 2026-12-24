import { defineConfig } from 'cf/config';

// Workers Builds deploys this Worker on every push to main.
export default defineConfig({
  worker: {
    name: 'popmart-pomodoro',
    compatibilityDate: '2026-07-10',
    compatibilityFlags: ['nodejs_compat'],
    domains: ['focus.katelock.com'],
    workersDev: true,
    previewUrls: true,
    observability: { enabled: true },
    assets: { notFoundHandling: 'single-page-application' },
  },
});
