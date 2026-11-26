import { defineConfig, lazyPlugins } from 'vite-plus';
import stylex from '@stylexjs/unplugin/vite';
import react from '@vitejs/plugin-react';

import { cloudflare } from '@cloudflare/vite-plugin';

const ignorePatterns = ['.claude/**', 'server/db/migrations/**'];

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  fmt: { ignorePatterns, singleQuote: true },
  lint: {
    ignorePatterns,
    plugins: ['react', 'typescript', 'oxc'],
    rules: {
      'react/rules-of-hooks': 'error',
      'react/only-export-components': [
        'warn',
        {
          allowConstantExport: true,
        },
      ],
      'vite-plus/prefer-vite-plus-imports': 'error',
    },
    options: {
      typeAware: true,
      typeCheck: true,
    },
    jsPlugins: [
      {
        name: 'vite-plus',
        specifier: 'vite-plus/oxlint-plugin',
      },
    ],
  },
  plugins: lazyPlugins(() =>
    mode === 'void-spa'
      ? [stylex({ styleResolution: 'application-order' }), react()]
      : [stylex({ styleResolution: 'application-order' }), react(), cloudflare()],
  ),
}));
