import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // The mod serves the build from its own root, so every asset path stays relative.
  base: './',
  // `npm run dev` against a running game or test server with the direct web port on.
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8765',
      '/icons': 'http://127.0.0.1:8765',
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Monaco alone is several MB; the warning says nothing useful for a local tool.
    chunkSizeWarningLimit: 8000,
  },
});
