# Focus & Friends

A delightful productivity app combining focus sessions (Pomodoro/Timer) with collectible gacha-style figurines from POPMART's Nyota series.

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Commands

The toolchain is [Vite+](https://viteplus.dev). Lint and format settings live in `vite.config.ts`.

```bash
npm install          # install dependencies
npm run dev          # the app without sign-in (vp dev) at http://localhost:5173
npm run check        # format, lint, types (vp check) and unused code (knip); runs on every PR
npm run lint         # lint only (vp lint)
npm run dev:void-preview  # the full app with sign-in and sync, on the Void dev server (Node 24)
npm test             # browser tests for the app without sign-in and the full app (install Chromium once with npx playwright install chromium)
npm test -- --project=static  # the app without sign-in only; doesn't start the Void server
npm run build        # type-check (tsc -b) and build of the app without sign-in into .cloudflare/output/
npm run preview      # build, then serve it in the Cloudflare Workers runtime (vp preview)
```

Run `npx vp fmt` to apply formatting.

In a fresh clone, run `npm run build:void-preview` before `npm run check`. It generates the types
that `server/` needs.

## Deploy

Every push to `main` deploys to [focus.katelock.com](https://focus.katelock.com/). Cloudflare
Workers Builds runs `npm run deploy`, which builds the Void app in [`server/`](server/), applies new
database migrations and deploys the `focus-friends` Worker.

[`server/void.config.ts`](server/void.config.ts) defines two targets, each with its own Worker and
D1 database:

| Target     | Worker                          | Deploy with                           |
| ---------- | ------------------------------- | ------------------------------------- |
| Production | `focus-friends`                 | a push to `main`, or `npm run deploy` |
| Preview    | `popmart-pomodoro-void-preview` | `npm run deploy:void-preview`         |

The old `popmart-pomodoro` Worker still holds the last version without sign-in. To fall back to it,
turn off automatic builds for `focus-friends`, then move the custom domain back to it in the
Cloudflare dashboard.

### Accounts and sync

Signed-out visitors keep the browser's guest board. Signing in
with Google syncs that account's task board across devices through
Fate at `/fate`, stored in D1. Open devices show each other's changes right away through a live
stream at `/fate-live`. The app stores no passwords and sends no email. Timers, blind boxes
and the shelf stay in the browser either way.

After signing in, a visitor can bring the browser's guest tasks into the account
once. They are added after the account's tasks, and repeating the import changes
nothing. Every save carries the board revision it started from, so a device with an
out-of-date board reloads the latest version instead of overwriting it.

The Void tools need Node 24, so install dependencies with it:
`npm exec --yes --package=node@24.22.3 -- npm ci`.

Google sign-in needs `AUTH_GOOGLE_CLIENT_ID` and `AUTH_GOOGLE_CLIENT_SECRET`. For the dev server, put
them in `server/.env`. For a deployed Worker, copy each value, then run this command, which keeps it out of
your shell history. The OAuth client's redirect URI is `<origin>/api/auth/callback/google`.

```bash
npx cf workers secrets update <name> --worker focus-friends --type secret_text --text "$(pbpaste)"
```

Other commands:

```bash
npm run dev:void-preview     # local Void dev server with a local D1 database
npm run build:void-preview   # Worker and client build into server/dist/
npm run deploy:void-preview  # build, apply migrations and deploy the preview
```

`npm run void:preview -- <command>` runs the pinned Void CLI for the preview, for
example `npm run void:preview -- db generate` after changing `server/db/schema.ts`.
Review and commit the generated migration. Put `DEPLOY_TARGET=production` in front to use
production instead.

Browsers store guest tasks and collections separately for each origin. The preview
starts with its own browser data.
