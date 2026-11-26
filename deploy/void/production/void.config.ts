export default {
  target: 'cloudflare',
  inference: { appType: 'spa', outputDir: 'dist' },
  worker: {
    compatibility_date: '2026-07-10',
    compatibility_flags: ['nodejs_compat'],
  },
  cloudflare: {
    name: 'popmart-pomodoro',
    workers_dev: true,
    preview_urls: true,
    routes: [{ pattern: 'focus.katelock.com', custom_domain: true }],
    observability: { enabled: true },
  },
};
