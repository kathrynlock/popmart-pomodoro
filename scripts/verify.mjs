// `vp run verify`: every check a change needs, and no more. Unit tests and `check` take seconds.
// Browser tests take minutes, so what changed since main picks them. CI runs all of them.
import { execFileSync, spawnSync } from 'node:child_process';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n');
const base = git('merge-base', 'HEAD', 'origin/main')[0];
const changed = [
  ...git('diff', '--name-only', base),
  ...git('ls-files', '--others', '--exclude-standard'),
].filter(Boolean);
const touches = (pattern) => changed.some((file) => pattern.test(file));

const everything = touches(/^(package(-lock)?\.json|playwright\.config\.mjs)$/);
const server = touches(/^(server\/|tests\/(sync\.spec|axe|saves))/);
// The signed-in app reuses these, with its own copy of the data.
const shared = touches(/^src\/(board|state)\//);
const page = touches(
  /^(src|public)\/|^(index\.html|vite\.config\.ts)$|^tests\/((app|images)\.spec|axe|saves)/,
);
const offline = touches(/^(public\/sw|tests\/offline\.spec|scripts\/sw-off)|offline/i);

const steps = [['test:unit'], ['check']];
const synced = everything || server || shared;
const tests = [];
if (synced || page) tests.push('app.spec', 'images.spec');
if (synced) tests.push('sync.spec');
if (everything || offline) tests.push('offline.spec');
if (tests.length) steps.push(['test', ...tests]);

for (const step of steps) {
  console.log(`\n> vp run ${step.join(' ')}`);
  const { status } = spawnSync('vp', ['run', ...step], { stdio: 'inherit' });
  if (status !== 0) process.exit(status ?? 1);
}
