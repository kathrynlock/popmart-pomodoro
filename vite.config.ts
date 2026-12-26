import cloudflareLint from '@cloudflare/oxlint-config/vite-plus';
import { defineConfig } from 'vite-plus';
import stylex from '@stylexjs/unplugin/vite';
import react from '@vitejs/plugin-react';

import { cloudflare } from '@cloudflare/vite-plugin';

const ignorePatterns = ['.claude/**', 'server/db/migrations/**'];

const off = (...rules: string[]) => Object.fromEntries(rules.map((rule) => [rule, 'off'] as const));

// Cloudflare's preset is here for the mistakes it catches, such as a promise nobody handles.
const presetRulesOff = off(
  // Style this code doesn't follow. Oxfmt decides the formatting.
  'curly',
  'import/consistent-type-specifier-style',
  'import/no-namespace', // StyleX is imported as a namespace
  'no-promise-executor-return',
  'quality/no-array-filter-map',
  'react/button-has-type',
  'react/no-unescaped-entities',
  'typescript/array-type',
  'unicorn/consistent-function-scoping',
  'unicorn/numeric-separators-style',
  '@nkzw/no-instanceof',
  // Unparsed data is `unknown` here until something checks it.
  'quality/no-unknown-returns',
  'quality/no-unsafe-dictionary-type',
);

// https://vite.dev/config/
export default defineConfig({
  fmt: { ignorePatterns, singleQuote: true },
  lint: {
    extends: [cloudflareLint],
    env: cloudflareLint.env, // `extends` leaves this out
    ignorePatterns,
    rules: {
      ...presetRulesOff,
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'react/only-export-components': [
        'error',
        {
          allowConstantExport: true,
          // AppContext's hooks sit beside its provider, so editing that file reloads the page.
          allowExportNames: ['useAppActions', 'useAppDispatch', 'useAppState'],
        },
      ],
      'vite-plus/prefer-vite-plus-imports': 'error',
      '@stylexjs/no-unused': 'error',
    },
    overrides: [
      {
        files: ['src/**'],
        rules: {
          'no-restricted-imports': [
            'error',
            {
              patterns: [
                {
                  regex: String.raw`^(\.\./)+server/`,
                  message:
                    'src/ also runs without the server. Pass it in from server/client/, as main.tsx does.',
                },
              ],
            },
          ],
        },
      },
    ],
    jsPlugins: [
      { name: 'vite-plus', specifier: 'vite-plus/oxlint-plugin' },
      '@stylexjs/eslint-plugin',
    ],
  },
  test: { include: ['tests/*.test.{ts,mjs}'] },
  plugins: [
    stylex({ enableFontSizePxToRem: true, styleResolution: 'application-order' }),
    react(),
    cloudflare(),
  ],
});
