import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type { Page, PageEntry, PageSlot } from '../../domain/pages/pages';
import {
  catalogDbPath,
  openCatalogDb,
  transaction,
  type TableColumns,
} from '../platform/catalog-db';

const TABLE_COLUMNS: TableColumns = {
  pages: {
    id: 'TEXT PRIMARY KEY NOT NULL',
    name: 'TEXT NOT NULL',
    position: 'INTEGER NOT NULL',
  },
  page_slots: {
    page_id: 'TEXT NOT NULL',
    position: 'INTEGER NOT NULL',
    kind: 'TEXT NOT NULL',
    name: 'TEXT NOT NULL',
  },
};

const DDL = `
  DROP TABLE IF EXISTS page_slots;
  DROP TABLE IF EXISTS pages;
  CREATE TABLE pages (
    id       TEXT PRIMARY KEY NOT NULL,
    name     TEXT NOT NULL,
    position INTEGER NOT NULL
  );
  -- kind and name point into another database, so nothing here can enforce them:
  -- a slot whose Scene or Effect left its catalog stays, and the picker draws it as missing.
  CREATE TABLE page_slots (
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

export function openPagesDb(path: string): DatabaseSync {
  return openCatalogDb(path, TABLE_COLUMNS, DDL);
}

export function readPages(db: DatabaseSync): Page[] {
  const pages = db.prepare('SELECT id, name FROM pages ORDER BY position, id').all() as {
    id: string;
    name: string;
  }[];
  const slots = db.prepare(
    'SELECT position, kind, name FROM page_slots WHERE page_id = ? ORDER BY position',
  );
  return pages.map((page) => ({ ...page, slots: slots.all(page.id) as unknown as PageSlot[] }));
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
    // Cleared outright rather than left to the cascade: the schema check compares
    // columns and cannot see whether this file's foreign key survived.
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

/** Onto an empty slot it moves; onto a filled one the two trade places, so a
 * drag never destroys what it lands on. */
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

/** Refuses a database that already holds a Page: this is a one-off starting
 * point, and running it twice would double every Page. */
export function seedPages(db: DatabaseSync, pages: { name: string; entries: PageEntry[] }[]): void {
  transaction(db, () => {
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM pages').get() as { count: number };
    if (count > 0) throw new Error(`${count} page${count === 1 ? '' : 's'} already exist`);

    const insertSlot = db.prepare(
      'INSERT INTO page_slots (page_id, position, kind, name) VALUES (?, ?, ?, ?)',
    );
    for (const page of pages) {
      const id = insertPage(db, pageName(page.name));
      for (const [position, entry] of page.entries.entries()) {
        insertSlot.run(id, position, entry.kind, entry.name);
      }
    }
  });
}
