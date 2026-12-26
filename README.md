# Focus & Friends

A delightful productivity app combining focus sessions (Pomodoro/Timer) with collectible gacha-style figurines from POPMART's Nyota series.

## Where things are

| Folder           | What's in it                                                            |
| ---------------- | ----------------------------------------------------------------------- |
| `src/board/`     | Task columns and cards, adding a task, how tasks are read and saved     |
| `src/timer/`     | Sessions: starting, counting down, ending, alerts and the focus history |
| `src/figures/`   | Blind boxes, the shelf, the collection and the list of figures          |
| `src/header/`    | The greeting and the person's name                                      |
| `src/state/`     | The app's state and actions, shared types and saving to the browser     |
| `src/ui/`        | Pieces any feature can use: windows, confetti, undo                     |
| `src/styles/`    | Global CSS, fonts and the phone breakpoint                              |
| `server/`        | The Void app: sign-in, sync, shared shelf pages and phone alerts        |
| `server/client/` | The signed-in side of the app, which wraps `src/`                       |
| `tests/`         | Unit tests (`*.test.*`) and browser tests (`*.spec.mjs`)                |
| `scripts/`       | Importing Pop Mart sets, resizing pictures, making keys                 |
| `old-address/`   | The redirect from the app's first address                               |

## Commands

The toolchain is [Vite+](https://viteplus.dev). Install its `vp` command once per computer:

```bash
brew tap voidzero-dev/vite-plus https://github.com/voidzero-dev/vite-plus
brew install voidzero-dev/vite-plus/vp
```

`vp` runs every command here with the Node version in `package.json`, whatever Node the computer has.
On first use it offers to manage Node everywhere by adding lines to your shell's startup files. This
project doesn't need them. Lint and format settings live in `vite.config.ts`.

```bash
vp install                    # install dependencies
vp run dev                    # the app without sign-in (vp dev) at http://localhost:5173
vp run check                  # format, lint, types (vp check) and unused code (knip); runs on every PR
vp run lint                   # lint only (vp lint)
vp run dev:void-preview       # the full app with sign-in and sync, on the Void dev server (Node 24)
vp run test:unit              # unit tests (Vitest), about a second; runs on every PR
vp run test                   # browser tests for the app without sign-in and the full app (install Chromium once with vp exec playwright install chromium)
vp run test --project=static  # the app without sign-in only; doesn't start the Void server
vp run build                  # type-check (tsrs -b) and build of the app without sign-in into .cloudflare/output/
vp run preview                # build, then serve it in the Cloudflare Workers runtime (vp preview)
```

Run `vp fmt` to apply formatting.

In a fresh clone, run `vp run build:void-preview` before `vp run check`. It generates the types
that `server/` needs.

## Latest sets from Pop Mart

The [weekly job](.github/workflows/sync-popmart.yml) checks the [US Nyota collection](https://www.popmart.com/us/collection/nyota)
on Mondays at 06:23 UTC. To run it manually, select **Sync Pop Mart catalog** in Actions and run it
on `main`. It skips the import while a catalog pull request is open.

The importer skips known product IDs and matching set names. It only adds new figure and plush
sets to [the generated catalog](src/figures/popmartSets.generated.json) and saves their artwork under
`public/`. A rename or removal on Pop Mart leaves earned figures and shared shelf links intact.
Make corrections to published sets by hand and keep the existing figure IDs.

When new sets pass the checks and both builds, the job opens a pull request with thumbnails.
Check the box art, names and secret figures before merging. GitHub may ask you to approve the
pull request checks. In **Settings → Actions → General → Workflow permissions**, enable
**Allow GitHub Actions to create and approve pull requests**. The job never approves or merges.

With dependencies installed, run `vp run sync:popmart --dry-run` to preview,
`vp run sync:popmart` to write new sets locally, and `vp run test:unit catalog` for its offline tests.

## Deploy

Every push to `main` deploys to [focus.katelock.com](https://focus.katelock.com/). Cloudflare
Workers Builds runs `vp run deploy`, which builds the Void app in [`server/`](server/), applies new
database migrations and deploys the `focus-friends` Worker.

[`server/void.config.ts`](server/void.config.ts) defines two targets, each with its own Worker and
D1 database:

| Target     | Worker                          | Deploy with                          |
| ---------- | ------------------------------- | ------------------------------------ |
| Production | `focus-friends`                 | a push to `main`, or `vp run deploy` |
| Preview    | `popmart-pomodoro-void-preview` | `vp run deploy:void-preview`         |

The app's first address, `popmart-pomodoro.kathrynerynlock.workers.dev`, sends people to
`focus.katelock.com`. Its settings are in `old-address/`, deployed by hand with
`cd old-address && vp exec cf deploy site`. Pull request previews use the same Worker but have addresses
of their own.

To undo a bad production deploy, roll `focus-friends` back to an earlier version in the Cloudflare
dashboard.

### Accounts and sync

Signed-out visitors keep the browser's guest board. Signing in
with Google syncs that account's task board across devices through
Fate at `/fate`, stored in D1. Open devices show each other's changes right away through a live
stream at `/fate-live`. The timer, blind boxes, shelf and focus history sync with the account too. The
app stores no passwords and sends no email.

After signing in, a visitor can bring the browser's guest tasks into the account
once. They are added after the account's tasks, and repeating the import changes
nothing. Each task edit is sent as its own change and applied to the newest board, so edits from
several devices combine.

The Void tools need Node 24, which `vp` uses by itself (`devEngines` in `package.json`).

Google sign-in needs `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`. For the dev server, put
them in `server/.env`. For a deployed Worker, copy each value, then run this command, which keeps it out of
your shell history. The OAuth client's redirect URI is `<origin>/api/auth/callback/google`.

```bash
vp exec cf workers secrets update <name> --worker focus-friends --type secret_text --text "$(pbpaste)"
```

Phone alerts are signed with `VAPID_PRIVATE_KEY`, which each deployed Worker needs too. Use
`"$(node ../scripts/make-push-key.mjs)"` as the `--text`. Changing a key later stops alerts on every
phone that has them on.

Other commands:

```bash
vp run dev:void-preview     # local Void dev server with a local D1 database
vp run build:void-preview   # Worker and client build into server/dist/
vp run deploy:void-preview  # build, apply migrations and deploy the preview
```

`vp run void:preview <command>` runs the pinned Void CLI for the preview, for
example `vp run void:preview db generate` after changing `server/db/schema.ts`.
Review and commit the generated migration. Put `DEPLOY_TARGET=production` in front to use
production instead.

Browsers store guest tasks and collections separately for each origin. The preview
starts with its own browser data.
