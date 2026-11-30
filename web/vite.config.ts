/// <reference types="vitest/config" />
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

/**
 * Blockly's pictures and cursors (trash can, zoom buttons) would come from static.blockly.com.
 * The editor must work offline and talk to no one but the game, so they ship with it instead.
 */
function blocklyMedia(): Plugin {
  const dir = join('node_modules', 'blockly', 'media');
  const PREFIX = '/blockly-media/';
  const TYPES: Record<string, string> = { svg: 'image/svg+xml', png: 'image/png', gif: 'image/gif', cur: 'image/x-icon', mp3: 'audio/mpeg' };
  return {
    name: 'blockly-media',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(PREFIX)) return next();
        const name = req.url.slice(PREFIX.length).split('?')[0];
        if (!readdirSync(dir).includes(name)) return next();
        res.setHeader('Content-Type', TYPES[name.split('.').pop()!] ?? 'application/octet-stream');
        res.end(readFileSync(join(dir, name)));
      });
    },
    generateBundle() {
      for (const name of readdirSync(dir)) {
        this.emitFile({ type: 'asset', fileName: `blockly-media/${name}`, source: readFileSync(join(dir, name)) });
      }
    },
  };
}

export default defineConfig({
  plugins: [svelte(), blocklyMedia()],
  // The mod serves the build from its own root, so every asset path stays relative.
  base: './',
  // `npm run dev` against a running game or test server with the direct web port on.
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8765',
      '/icons': 'http://127.0.0.1:8765',
    },
  },
  test: {
    setupFiles: ['src/test-setup.ts'],
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // Monaco alone is several MB; the warning says nothing useful for a local tool.
    chunkSizeWarningLimit: 8000,
  },
});
