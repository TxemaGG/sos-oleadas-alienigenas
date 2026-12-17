import { defineConfig } from 'vite';

export default defineConfig({
  // Rutas relativas: el mismo build funciona en la raíz (local, vite preview) y en la
  // subcarpeta de GitHub Pages (https://txemagg.github.io/sos-oleadas-alienigenas/).
  base: './',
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
