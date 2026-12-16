import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    open: false,
  },
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
  },
});
