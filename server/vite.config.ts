import stylex from '@stylexjs/unplugin/vite';
import react from '@vitejs/plugin-react';
import { fate } from 'react-fate/vite';
import { defineConfig } from 'vite-plus';
import { voidPlugin } from 'void';

// The signed-in preview: this folder is the Void app (routes/, db/, fate/), and its client
// renders the app from ../src with an account-backed task board.
export default defineConfig({
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              // React rarely changes, so on its own it stays in the browser's cache across deploys.
              groups: [{ name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// }],
            },
          },
        },
      },
    },
    void_worker: {
      optimizeDeps: {
        exclude: ['@nkzw/fate/client', 'react-fate/client', 'void-fate/react'],
        include: ['react-fate'],
      },
    },
  },
  optimizeDeps: {
    exclude: ['@nkzw/fate/client', 'react-fate/client', 'void-fate/react'],
    // Vite's first scan misses these. Found late, they reload the page: on a fresh start, or at the
    // first sign-in.
    include: ['better-auth/react', '@nkzw/fate/server', 'void/live/client'],
  },
  plugins: [
    voidPlugin(),
    stylex({ enableFontSizePxToRem: true, styleResolution: 'application-order' }),
    react(),
    fate({ module: './fate/server.ts', transport: 'void' }),
  ],
  publicDir: '../public',
  server: { fs: { allow: ['..'] } },
  ssr: { noExternal: ['void-fate'] },
});
