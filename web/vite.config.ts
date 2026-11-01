import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

export default defineConfig({
  plugins: [svelte()],
  // The mod serves the build from its own root, so every asset path stays relative.
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Monaco alone is several MB; the warning says nothing useful for a local tool.
    chunkSizeWarningLimit: 8000,
  },
});
