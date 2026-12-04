import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import { loadDotEnv } from './server/platform/env';
import { vjGuiEffectsApiPlugin } from './server/catalog/effects-api-plugin';
import { vjGuiWordbankApiPlugin } from './server/wordbank/wordbank-api-plugin';
import { vjGuiTextStateApiPlugin } from './server/textstate/textstate-api-plugin';
import { vjGuiScenesApiPlugin } from './server/catalog/scenes-api-plugin';
import { vjGuiPagesApiPlugin } from './server/pages/pages-api-plugin';
import { vjGuiThumbnailsPlugin } from './server/catalog/thumbnails-plugin';
import { vjGuiUsageApiPlugin } from './server/usage/usage-api-plugin';
import { vjGuiCameraApiPlugin } from './server/camera/camera-api-plugin';

loadDotEnv();

export default defineConfig({
  plugins: [
    solid(),
    vjGuiWordbankApiPlugin(),
    vjGuiTextStateApiPlugin(),
    vjGuiScenesApiPlugin(),
    vjGuiEffectsApiPlugin(),
    vjGuiPagesApiPlugin(),
    vjGuiThumbnailsPlugin(),
    vjGuiUsageApiPlugin(),
    vjGuiCameraApiPlugin(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@domain': fileURLToPath(new URL('./domain', import.meta.url)),
    },
  },
  server: {
    // The SQLite file (+ its -wal/-shm journals) is rewritten on every store
    // mutation. Without this, Vite's watcher sees those writes as project
    // file changes and force-reloads the page after every edit.
    watch: { ignored: ['**/data/**'] },
  },
});
