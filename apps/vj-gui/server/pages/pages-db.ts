import { randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MAX_PAGE_SLOTS, isPageSlot, type Page, type PageEntry } from '../../domain/pages/pages';
import { catalogDbPath, requireRestoredDb, transaction } from '../platform/catalog-db';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS pages (
    id       TEXT PRIMARY KEY NOT NULL,
    name     TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  -- kind and name point into another database, so nothing here can enforce them.
  CREATE TABLE IF NOT EXISTS page_slots (
    page_id  TEXT NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    kind     TEXT NOT NULL,
    name     TEXT NOT NULL,
    PRIMARY KEY (page_id, position)
  );
`;

export function pagesDbPath(): string {
  return catalogDbPath('VJ_PAGES_DB', 'pages.db');
}

// Not openCatalogDb: its schema repair drops tables, and no Scan can bring a Page back.
export function openPagesDb(path: string): DatabaseSync {
  requireRestoredDb(path);
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(SCHEMA);
  return db;
}

export function readPages(db: DatabaseSync): Page[] {
  const pages = db.prepare('SELECT id, name FROM pages ORDER BY position, id').all() as {
    id: string;
    name: string;
  }[];
  const slots = db.prepare(
    'SELECT position, kind, name FROM page_slots WHERE page_id = ? ORDER BY position',
  );
  // One bad row would otherwise fail the browser's validation of every Page.
  return pages.map((page) => ({
    ...page,
    slots: (slots.all(page.id) as unknown[]).filter(isPageSlot),
  }));
}

function pageName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('a page needs a name');
  return trimmed;
}

function requirePage(db: DatabaseSync, id: string): void {
  if (db.prepare('SELECT 1 FROM pages WHERE id = ?').get(id) === undefined) {
    throw new Error(`no such page "${id}"`);
  }
}

function pageIds(db: DatabaseSync): string[] {
  const rows = db.prepare('SELECT id FROM pages ORDER BY position, id').all() as { id: string }[];
  return rows.map((row) => row.id);
}

function writePageOrder(db: DatabaseSync, ids: string[]): void {
  const update = db.prepare('UPDATE pages SET position = ? WHERE id = ?');
  for (const [index, id] of ids.entries()) update.run(index, id);
}

function insertPage(db: DatabaseSync, name: string): string {
  const id = randomUUID();
  const { next } = db.prepare('SELECT COALESCE(MAX(position) + 1, 0) AS next FROM pages').get() as {
    next: number;
  };
  db.prepare('INSERT INTO pages (id, name, position) VALUES (?, ?, ?)').run(id, name, next);
  return id;
}

export function createPage(db: DatabaseSync, name: string): string {
  const page = pageName(name);
  return transaction(db, () => insertPage(db, page));
}

export function renamePage(db: DatabaseSync, id: string, name: string): void {
  const page = pageName(name);
  const { changes } = db.prepare('UPDATE pages SET name = ? WHERE id = ?').run(page, id);
  if (changes === 0) throw new Error(`no such page "${id}"`);
}

export function deletePage(db: DatabaseSync, id: string): void {
  transaction(db, () => {
    // Cleared outright: nothing verifies that this file's foreign key, and so its cascade, exists.
    db.prepare('DELETE FROM page_slots WHERE page_id = ?').run(id);
    const { changes } = db.prepare('DELETE FROM pages WHERE id = ?').run(id);
    if (changes === 0) throw new Error(`no such page "${id}"`);
    writePageOrder(db, pageIds(db));
  });
}

export function setPageOrder(db: DatabaseSync, ids: string[]): void {
  transaction(db, () => {
    const current = pageIds(db);
    if (ids.length !== current.length || !current.every((id) => ids.includes(id))) {
      throw new Error('page order must list every page exactly once');
    }
    writePageOrder(db, ids);
  });
}

export function setPageSlot(
  db: DatabaseSync,
  pageId: string,
  position: number,
  entry: PageEntry,
): void {
  transaction(db, () => {
    requirePage(db, pageId);
    db.prepare(
      `INSERT INTO page_slots (page_id, position, kind, name) VALUES (?, ?, ?, ?)
       ON CONFLICT(page_id, position) DO UPDATE SET kind = excluded.kind, name = excluded.name`,
    ).run(pageId, position, entry.kind, entry.name);
  });
}

/** Clearing an already-empty slot is a no-op: a menu can be open over a stale view. */
export function clearPageSlot(db: DatabaseSync, pageId: string, position: number): void {
  db.prepare('DELETE FROM page_slots WHERE page_id = ? AND position = ?').run(pageId, position);
}

// Onto a filled slot the two trade places, so a drag never destroys what it lands on.
export function movePageSlot(
  db: DatabaseSync,
  pageId: string,
  from: number,
  to: number,
  toPageId: string = pageId,
): void {
  if (pageId === toPageId && from === to) return;
  transaction(db, () => {
    requirePage(db, toPageId);
    const read = db.prepare('SELECT kind, name FROM page_slots WHERE page_id = ? AND position = ?');
    const moving = read.get(pageId, from) as PageEntry | undefined;
    if (!moving) throw new Error(`no page slot at ${from}`);
    const displaced = read.get(toPageId, to) as PageEntry | undefined;

    const remove = db.prepare('DELETE FROM page_slots WHERE page_id = ? AND position = ?');
    remove.run(pageId, from);
    remove.run(toPageId, to);
    const insert = db.prepare(
      'INSERT INTO page_slots (page_id, position, kind, name) VALUES (?, ?, ?, ?)',
    );
    insert.run(toPageId, to, moving.kind, moving.name);
    if (displaced) insert.run(pageId, from, displaced.kind, displaced.name);
  });
}

// A one-off starting point: run twice it would double every Page, so it refuses once one exists.
// Entries past what one Page can hold carry on in a numbered Page after it.
export function seedPages(db: DatabaseSync, pages: { name: string; entries: PageEntry[] }[]): void {
  transaction(db, () => {
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM pages').get() as { count: number };
    if (count > 0) throw new Error(`${count} page${count === 1 ? '' : 's'} already exist`);

    const insertSlot = db.prepare(
      'INSERT INTO page_slots (page_id, position, kind, name) VALUES (?, ?, ?, ?)',
    );
    for (const page of pages) {
      const name = pageName(page.name);
      let id = insertPage(db, name);
      for (const [index, entry] of page.entries.entries()) {
        const position = index % MAX_PAGE_SLOTS;
        if (index > 0 && position === 0) {
          id = insertPage(db, `${name} ${index / MAX_PAGE_SLOTS + 1}`);
        }
        insertSlot.run(id, position, entry.kind, entry.name);
      }
    }
  });
}
