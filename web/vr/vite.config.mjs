// Builds the VR office spike page (web/vr) into dist-vr/: one index.html plus one JS file.
//   npm run vr:build
// It bundles the app's own client code (lib/manager.ts, lib/hermes.ts, lib/work.ts, lib/sprites.ts).
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  resolve: { alias: { '@': root } },
  build: { outDir: `${root}dist-vr`, emptyOutDir: true, target: 'es2022' },
  server: { host: '127.0.0.1', port: 8765, strictPort: true },
  preview: { host: '127.0.0.1', port: 8765, strictPort: true },
});
