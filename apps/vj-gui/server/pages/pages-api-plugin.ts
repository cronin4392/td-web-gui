import type { Plugin } from 'vite';
import { isPageEntry, isPageSlotPosition } from '../../domain/pages/pages';
import {
  catalogApiHandler,
  fields,
  sqliteApiPlugin,
  text,
  type CatalogAction,
} from '../platform/api-plugin';
import {
  clearPageSlot,
  createPage,
  deletePage,
  movePageSlot,
  openPagesDb,
  pagesDbPath,
  readPages,
  renamePage,
  setPageOrder,
  setPageSlot,
} from './pages-db';

const ROUTE = '/api/pages';

function position(body: Record<string, unknown>, key: string): number {
  const value = body[key];
  if (!isPageSlotPosition(value)) throw new Error(`expected ${key} to be a page slot position`);
  return value;
}

const actions: Record<string, CatalogAction> = {
  create: (body) => {
    const name = text(fields(body), 'name');
    return (db) => void createPage(db, name);
  },

  rename: (body) => {
    const parsed = fields(body);
    const [id, name] = [text(parsed, 'id'), text(parsed, 'name')];
    return (db) => renamePage(db, id, name);
  },

  delete: (body) => {
    const id = text(fields(body), 'id');
    return (db) => deletePage(db, id);
  },

  order: (body) => {
    const ids = fields(body).ids;
    if (!Array.isArray(ids) || !ids.every((id) => typeof id === 'string')) {
      throw new Error('expected { ids: string[] }');
    }
    return (db) => setPageOrder(db, ids as string[]);
  },

  'slots/set': (body) => {
    const parsed = fields(body);
    const [page, at] = [text(parsed, 'page'), position(parsed, 'position')];
    if (!isPageEntry(parsed)) throw new Error('expected a kind and a name');
    const entry = { kind: parsed.kind, name: parsed.name };
    return (db) => setPageSlot(db, page, at, entry);
  },

  'slots/clear': (body) => {
    const parsed = fields(body);
    const [page, at] = [text(parsed, 'page'), position(parsed, 'position')];
    return (db) => clearPageSlot(db, page, at);
  },

  'slots/move': (body) => {
    const parsed = fields(body);
    const page = text(parsed, 'page');
    const [from, to] = [position(parsed, 'from'), position(parsed, 'to')];
    const toPage = parsed.toPage === undefined ? page : text(parsed, 'toPage');
    return (db) => movePageSlot(db, page, from, to, toPage);
  },
};

export const pagesApiHandler = catalogApiHandler({ read: readPages, actions });

export function vjGuiPagesApiPlugin(): Plugin {
  return sqliteApiPlugin({
    name: 'vj-gui-pages-api',
    route: ROUTE,
    openDb: () => openPagesDb(pagesDbPath()),
    handler: pagesApiHandler,
  });
}
