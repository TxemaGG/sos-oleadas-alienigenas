import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    port: 5173,
    open: false,
  },
  build: {
    // Three.js ocupa ~550 kB minificado (~140 kB gzip): es esperado en un único bundle.
    chunkSizeWarningLimit: 700,
  },
  test: {
    include: ['tests/**/*.test.js'],
    environment: 'node',
  },
});
