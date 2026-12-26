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
  'unicorn/prefer-array-index-of',
  'unicorn/prefer-number-properties',
  'unicorn/prefer-string-replace-all',
  '@nkzw/no-instanceof',
  // The figure and drag code still uses `any`, and saved data is asserted after it's checked.
  'quality/no-chained-type-assertions',
  'quality/no-unknown-returns',
  'quality/no-unsafe-dictionary-type',
  'typescript/no-explicit-any',
  'typescript/no-non-null-assertion',
  'typescript/no-unsafe-argument',
  'typescript/no-unsafe-assignment',
  'typescript/no-unsafe-call',
  'typescript/no-unsafe-member-access',
  'typescript/no-unsafe-return',
  'typescript/no-unsafe-type-assertion',
);

// https://vite.dev/config/
export default defineConfig({
  fmt: { ignorePatterns, singleQuote: true },
  lint: {
    extends: [cloudflareLint],
    env: cloudflareLint.env,
    ignorePatterns: [...cloudflareLint.ignorePatterns, ...ignorePatterns],
    plugins: ['react', 'typescript', 'oxc'],
    rules: {
      ...presetRulesOff,
      eqeqeq: ['error', 'always', { null: 'ignore' }],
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
  plugins: [
    stylex({ enableFontSizePxToRem: true, styleResolution: 'application-order' }),
    react(),
    cloudflare(),
  ],
});
