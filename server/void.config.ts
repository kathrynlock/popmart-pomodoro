import { defineConfig } from 'void/config';

// The browser tests can't sign in to Google, so their dev server also accepts passwords.
const testing = process.env.TEST_PASSWORD_SIGN_IN === '1';

// Without DEPLOY_TARGET, commands use the local target. Its database exists only on your computer, so
// a command that forgets DEPLOY_TARGET can't change the live site.
const targets = {
  local: {
    name: 'focus-friends-local',
    database_name: 'focus-friends-local-db',
    database_id: '00000000-0000-0000-0000-000000000000',
    routes: [],
  },
  production: {
    name: 'focus-friends',
    database_name: 'focus-friends-db',
    database_id: 'a0c72e64-88fb-4323-9a43-e16dd8d26cf4',
    routes: [{ pattern: 'focus.katelock.com', custom_domain: true }],
  },
};

const targetName = process.env.DEPLOY_TARGET ?? 'local';
if (targetName !== 'local' && targetName !== 'production') {
  throw new Error(`DEPLOY_TARGET must be local or production, not ${targetName}.`);
}
if (testing && process.env.DEPLOY_TARGET) {
  throw new Error('TEST_PASSWORD_SIGN_IN is only for the test dev server.');
}
const { name, routes, ...database } = targets[targetName];

export default defineConfig({
  auth: { providers: testing ? ['google', 'email'] : ['google'] },
  database: { readReplication: false },
  inference: {
    appType: 'void',
    build: '../node_modules/.bin/vp build',
    // Void finds the live stream's Durable Object by scanning these folders for `void/live`.
    scanDirs: ['routes', 'fate'],
  },
  // Keep each drawn shelf image, so sharing the same shelf again doesn't draw it again.
  routing: {
    revalidate: { '/shelf-image/*': 2592000, '*': 0 },
    revalidateQueryAllowlist: { '/shelf-image/*': ['v'] },
  },
  worker: {
    compatibility_date: '2026-07-10',
    compatibility_flags: ['nodejs_compat'],
  },
  // Every ID is listed here, so switching targets needs no void.lock.json.
  cloudflare: {
    name,
    account_id: '6ed02e8b146c413d6fc0340c232e5489',
    d1_databases: [{ binding: 'DB', migrations_dir: './db/migrations', ...database }],
    ratelimits: [
      { name: 'SHELF_IMAGE_LIMITER', namespace_id: '2201', simple: { limit: 6, period: 60 } },
    ],
    workers_dev: true,
    preview_urls: true,
    routes,
    observability: { enabled: true },
  },
});
