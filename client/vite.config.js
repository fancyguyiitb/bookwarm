import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The API's CORS allowlist names this origin, so fail instead of silently changing port.
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './tests/helpers/setup.js',
    // Tests replace fetch; this only keeps a local .env file from changing the URLs.
    env: { VITE_API_BASE_URL: 'http://api.test' },
  },
});
