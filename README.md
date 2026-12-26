# Focus & Friends

A delightful productivity app combining focus sessions (Pomodoro/Timer) with collectible gacha-style figurines from POPMART's Nyota series.

## Commands

The toolchain is [Vite+](https://viteplus.dev). Install its `vp` command once per computer:

```bash
brew tap voidzero-dev/vite-plus https://github.com/voidzero-dev/vite-plus
brew install voidzero-dev/vite-plus/vp
```

`vp` runs every command here with the Node version in `package.json`, whatever Node the computer has.
On first use it offers to manage Node everywhere by adding lines to your shell's startup files. This
project doesn't need them.

```bash
vp install                              # install dependencies
vp exec playwright install chromium     # once per computer, for the browser tests
vp run dev                              # the app without sign-in, at http://localhost:5173
vp run dev:void-preview                 # the full app with sign-in and sync
vp run verify                           # every check your change needs; GitHub runs all of them
```

The other scripts are in `package.json`.

## Latest sets from Pop Mart

The [weekly job](.github/workflows/sync-popmart.yml) checks the [US Nyota collection](https://www.popmart.com/us/collection/nyota)
on Mondays at 06:23 UTC. To run it manually, select **Sync Pop Mart catalog** in Actions and run it
on `main`. It skips the import while a catalog pull request is open.

The importer skips known product IDs and matching set names. It only adds new figure and plush
sets to [the generated catalog](src/figures/importedSets.generated.json) and saves their artwork under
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
Workers Builds runs the `deploy` script, which builds the Void app in [`server/`](server/), applies new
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

### Secrets and the database

Google sign-in needs `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`. For the dev server, put
them in `server/.env`. For a deployed Worker, copy each value, then run this command, which keeps it out of
your shell history. The OAuth client's redirect URI is `<origin>/api/auth/callback/google`.

```bash
vp exec cf workers secrets update <name> --worker focus-friends --type secret_text --text "$(pbpaste)"
```

Phone alerts are signed with `VAPID_PRIVATE_KEY`, which each deployed Worker needs too. Use
`"$(vp exec node scripts/make-push-key.mjs)"` as the `--text`. Changing a key later stops alerts on every
phone that has them on.

`vp run void:preview <command>` runs the pinned Void CLI for the preview, for
example `vp run void:preview db generate` after changing `server/db/schema.ts`.
Review and commit the generated migration. Put `DEPLOY_TARGET=production` in front to use
production instead.
