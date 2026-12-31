import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default defineConfig(
  { ignores: ['**/dist/**', '**/dev-dist/**', '.cache/**', 'data/**'] },
  js.configs.recommended,
  ts.configs.recommended,
  svelte.configs.recommended,
  { languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: { parserOptions: { parser: ts.parser, extraFileExtensions: ['.svelte'] } },
  },
  {
    // Penjaga arah ketergantungan: domain tidak mengenal UI, database, SDK, atau layer luar.
    files: ['**/domain/**/*.ts', 'shared/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', {
        patterns: ['svelte', 'svelte/*', 'fastify', '@fastify/*', 'firebase', 'firebase/*', 'firebase-admin/*', 'idb', 'node:sqlite', '**/application/**', '**/infrastructure/**', '**/data/**', '**/presentation/**'],
      }],
    },
  },
);
