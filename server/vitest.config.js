import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globalSetup: './tests/helpers/global-setup.js',
    hookTimeout: 30_000,
  },
});
