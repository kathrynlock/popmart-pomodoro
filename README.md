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
npm test             # browser tests (install Chromium once with npx playwright install chromium)
npm run build        # type-check (tsc -b) and production build (vp build) into dist/
npm run preview      # build, then serve dist/ with the Cloudflare Workers runtime (wrangler dev)
npm run deploy       # build, then deploy production to Cloudflare through Void
```

Run `npx vp fmt` to apply formatting.

## Deploy through Void

Run `npm run deploy` to publish to [focus.katelock.com](https://focus.katelock.com/)
on the existing `popmart-pomodoro` Worker. The [production Void configuration](deploy/void/production/void.config.ts)
keeps both the custom domain and the Worker's `workers.dev` address.

### Preview

Run `npm run deploy:void-preview` to build the SPA and deploy it to the
`popmart-pomodoro-void-preview` Worker. The preview has its own
[Void configuration](deploy/void/void.config.ts) and uses the Cloudflare account
available to the Void CLI. Start with `npm run build:void-preview` for a local
build.

Browsers store tasks and collections separately for each origin. The preview
starts with its own browser data.
