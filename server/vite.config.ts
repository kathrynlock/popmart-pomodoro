import stylex from '@stylexjs/unplugin/vite';
import react from '@vitejs/plugin-react';
import { fate } from 'react-fate/vite';
import { defineConfig } from 'vite-plus';
import { voidPlugin } from 'void';

// The signed-in preview: this folder is the Void app (routes/, db/, fate/), and its client
// renders the app from ../src with an account-backed task board.
export default defineConfig({
  environments: {
    void_worker: {
      optimizeDeps: { exclude: ['@nkzw/fate/client', 'react-fate/client', 'void-fate/react'] },
    },
  },
  optimizeDeps: { exclude: ['@nkzw/fate/client', 'react-fate/client', 'void-fate/react'] },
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
