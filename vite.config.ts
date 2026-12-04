import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// The repository root still hosts the legacy static "Animatable" demo
// (index.html / index.js / style.css). The workbench uses its own HTML entry
// so the two never collide.
// GitHub Pages serves this project under /<repo>/, so the Pages workflow sets
// PAGES_BASE=/animatable/. Local dev, preview and CI builds default to '/'.
const base = process.env.PAGES_BASE ?? '/';
if (!base.startsWith('/') || !base.endsWith('/')) {
  throw new Error(`PAGES_BASE must start and end with "/", got "${base}"`);
}

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  build: {
    rollupOptions: {
      input: resolve(import.meta.dirname, 'workbench.html'),
    },
  },
  server: {
    open: '/workbench.html',
  },
});
