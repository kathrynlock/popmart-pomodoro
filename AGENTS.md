# Working in this repo

Run everything through Vite+: `vp run <script>`, or `vp exec <tool>` for a tool on its own. It uses
the Node version in `package.json`, which the server tools need. The Mac's own Node is older, so
`npm run` and `npx` fail for those. Bare `vp check` skips the script, so it leaves out knip. Bare
`vp test` runs only the unit tests.

`src/` is grouped by feature: `board/`, `timer/`, `figures/` and `header/`, each with its own
components, hooks, logic and data. Put a new file with the feature it belongs to. `state/` holds the app
state and shared types, and `ui/` holds what several features use. `server/client/` is the signed-in
app around `src/`, so `src/` never imports from `server/`. Lint enforces that.

Browser tests are the expensive step here: a full `vp run test` runs two dev servers and several
Chromium processes. Use the smallest check that covers your change, then run the full suite once
before you commit.

- Logic without a component in `src/`, `server/push.ts` or the catalog sync: `vp run test:unit`. It takes about a
  second. Test new logic there (`tests/*.test.ts`), with `expect` and `test` from `vite-plus/test`.
  Keep Playwright (`tests/*.spec.mjs`) for what needs a page, a server or two devices.
- Change in `src/` only: `vp exec playwright test --project=static`. Add `-g "part of a test name"`
  while iterating.
- Change in `server/`, or in the board code that `server/client` imports: add `--project=preview`.
- After an edit, run `vp check --continue-on-error`. It takes about a second and reports every format,
  lint and type problem at once, so don't run a separate type check. `vp check --fix` fixes the
  formatting.
- Run `vp run check` before you commit. It also runs knip, which fails on unused files, exports and
  packages. Knip can't see unused app state, styles or images, so remove those by hand when you
  replace a feature.
- Run one Playwright command at a time. Suites share ports 5197 and 5198, and one full run peaks
  near 2.4 GB of memory.
- If the machine is short of memory, add `--workers=2`. The full suite then peaks near 1.7 GB and
  takes about 20 seconds longer.
- Stop any dev server, preview server or browser you started, by the PID or port you started it
  with, before you finish.
- To compare many visual states, take the screenshots in one run instead of rerunning the suite
  after each small edit.

## One-off browser scripts

Playwright waits 30 seconds for each action by default, so one wrong selector costs 30 seconds.

- Call `page.setDefaultTimeout(5_000)` right after you create the page.
- Create the page with `reducedMotion: 'reduce'`, as the test config does. Playwright can't click an
  element that keeps moving.
- Skip the session timer with `page.clock.install()` and `page.clock.runFor(11_000)`. Don't wait for
  it.
