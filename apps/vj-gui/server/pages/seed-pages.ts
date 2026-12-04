import type { PageEntry } from '../../domain/pages/pages';
import { openScenesDb, readCatalog, scenesDbPath } from '../catalog/scenes-db';
import { loadDotEnv } from '../platform/env';
import { openPagesDb, pagesDbPath, seedPages } from './pages-db';

loadDotEnv();

const scenesDb = openScenesDb(scenesDbPath());
const pagesDb = openPagesDb(pagesDbPath());
try {
  const { scenes, tags } = readCatalog(scenesDb, '');
  const pages = tags.map((tag) => ({
    name: tag,
    entries: scenes
      .filter((scene) => !scene.hidden && scene.tags.includes(tag))
      .map((scene): PageEntry => ({ kind: 'scene', name: scene.name })),
  }));
  seedPages(pagesDb, pages);
  const slots = pages.reduce((sum, page) => sum + page.entries.length, 0);
  console.log(`seeded ${pages.length} pages holding ${slots} page slots -> ${pagesDbPath()}`);
} finally {
  scenesDb.close();
  pagesDb.close();
}
