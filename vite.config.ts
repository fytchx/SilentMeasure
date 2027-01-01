import { defineConfig } from 'vite';
import { resolve } from 'path';
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: resolve(__dirname, 'index.html'), map: resolve(__dirname, 'map.html'), game: resolve(__dirname, 'game.html'), ui: resolve(__dirname, 'ui.html') } } },
});
