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
npm run dev          # dev server (vp dev) at http://localhost:5173
npm run check        # format, lint, and type-aware checks (vp check)
npm run lint         # lint only (vp lint)
npm run dev:void-preview  # the signed-in sync preview on the Void dev server (Node 24)
npm test             # browser tests for the static app and the sync preview (install Chromium once with npx playwright install chromium)
npm test -- --project=static  # static app only; doesn't start the Void server
npm run build        # type-check (tsc -b) and production build (vp build) into .cloudflare/output/
npm run preview      # build, then serve it in the Cloudflare Workers runtime (vp preview)
```

Run `npx vp fmt` to apply formatting.

## Deploy

Every push to `main` deploys to [focus.katelock.com](https://focus.katelock.com/). Cloudflare
Workers Builds runs `npm run build`, then `cf deploy --prebuilt`. The Worker's settings, including
its custom domain, live in [`cloudflare.config.ts`](cloudflare.config.ts). To check a deploy without
publishing it, run `npm run build && npx cf deploy --prebuilt --dry-run`.

Production stays a static app: every board lives in the browser.

### Preview with synced tasks

The `popmart-pomodoro-void-preview` Worker runs the full-stack Void app in
[`server/`](server/). Signed-out visitors keep the browser's guest board. Signing in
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
them in `server/.env`. For the preview, copy each value, then run this command, which keeps it out of
your shell history. The OAuth client's redirect URI is `<origin>/api/auth/callback/google`.

```bash
npx cf workers secrets update <name> --worker popmart-pomodoro-void-preview --type secret_text --text "$(pbpaste)"
```

The preview's other commands:

```bash
npm run dev:void-preview     # local Void dev server with a local D1 database
npm run build:void-preview   # Worker and client build into server/dist/
npm run deploy:void-preview  # build, create D1 and the auth secret if missing, apply migrations, deploy
```

`npm run void:preview -- <command>` runs the pinned Void CLI for the preview, for
example `npm run void:preview -- db generate` after changing `server/db/schema.ts`.
Review and commit the generated migration, and commit `server/void.lock.json` when a
deploy updates it.

Browsers store guest tasks and collections separately for each origin. The preview
starts with its own browser data.
