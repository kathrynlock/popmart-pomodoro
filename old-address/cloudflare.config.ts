import { defineConfig } from 'cf/config';

// The app's first address, popmart-pomodoro.kathrynerynlock.workers.dev, which now only sends people
// to focus.katelock.com. Deployed by hand: cd old-address && vp exec cf deploy site
//
// Pull request previews use the same Worker with the settings in ../cloudflare.config.ts. They have
// addresses of their own and never replace this.
export default defineConfig({
  worker: {
    name: 'popmart-pomodoro',
    compatibilityDate: '2026-07-10',
    workersDev: true,
    previewUrls: true,
    observability: { enabled: true },
  },
});
