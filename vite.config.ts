/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import preact from '@preact/preset-vite';

export default defineConfig({
  plugins: [preact()],
  build: {
    target: 'es2022',
  },
  test: {
    // The tender scraper has its own package and tests.
    exclude: [...configDefaults.exclude, 'apify-tender-scraper/**'],
  },
});
