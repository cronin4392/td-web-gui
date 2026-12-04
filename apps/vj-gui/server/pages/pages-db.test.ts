// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  clearPageSlot,
  createPage,
  deletePage,
  movePageSlot,
  openPagesDb,
  readPages,
  renamePage,
  seedPages,
  setPageOrder,
  setPageSlot,
} from './pages-db';

let dir: string;
let db: DatabaseSync;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-pages-db-'));
  db = openPagesDb(join(dir, 'pages.db'));
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

const names = () => readPages(db).map((page) => page.name);
const slots = (id: string) => readPages(db).find((page) => page.id === id)?.slots;

describe('openPagesDb', () => {
  it('keeps every page when the file carries a column this code does not know', () => {
    const id = createPage(db, 'Warmup');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });
    db.exec('ALTER TABLE page_slots ADD COLUMN note TEXT');
    db.close();

    db = openPagesDb(join(dir, 'pages.db'));

    expect(readPages(db)).toEqual([
      { id, name: 'Warmup', slots: [{ position: 0, kind: 'scene', name: 'Tunnel' }] },
    ]);
  });
});

describe('readPages', () => {
  it('leaves out a row no page slot could be, and keeps the rest', () => {
    const id = createPage(db, 'Warmup');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });
    const insert = db.prepare(
      'INSERT INTO page_slots (page_id, position, kind, name) VALUES (?, ?, ?, ?)',
    );
    insert.run(id, 9999, 'scene', 'Stars');
    insert.run(id, 1, 'layer', 'Stars');

    expect(slots(id)).toEqual([{ position: 0, kind: 'scene', name: 'Tunnel' }]);
  });
});

describe('pages', () => {
  it('appends a created page after the ones already there', () => {
    createPage(db, 'Warmup');
    createPage(db, '  Peak  ');

    expect(names()).toEqual(['Warmup', 'Peak']);
  });

  it('refuses a blank name', () => {
    expect(() => createPage(db, '   ')).toThrow('needs a name');
  });

  it('lets two pages share a name', () => {
    createPage(db, 'Peak');
    createPage(db, 'Peak');

    expect(names()).toEqual(['Peak', 'Peak']);
  });

  it('renames a page and keeps its slots', () => {
    const id = createPage(db, 'Warmup');
    setPageSlot(db, id, 3, { kind: 'scene', name: 'Tunnel' });

    renamePage(db, id, 'Opening');

    expect(readPages(db)).toEqual([
      { id, name: 'Opening', slots: [{ position: 3, kind: 'scene', name: 'Tunnel' }] },
    ]);
  });

  it('reports a rename aimed at a vanished page', () => {
    expect(() => renamePage(db, 'ghost', 'Opening')).toThrow('ghost');
  });

  it('deletes a page with its slots and closes the gap in the order', () => {
    const first = createPage(db, 'A');
    const second = createPage(db, 'B');
    const third = createPage(db, 'C');
    setPageSlot(db, second, 0, { kind: 'effect', name: 'Blur' });

    deletePage(db, second);
    createPage(db, 'D');

    expect(names()).toEqual(['A', 'C', 'D']);
    expect(db.prepare('SELECT COUNT(*) AS count FROM page_slots').get()).toEqual({ count: 0 });
    expect(readPages(db).map((page) => page.id)).toEqual(expect.arrayContaining([first, third]));
  });

  it('reorders pages from a full list of ids', () => {
    const a = createPage(db, 'A');
    const b = createPage(db, 'B');
    const c = createPage(db, 'C');

    setPageOrder(db, [c, a, b]);

    expect(names()).toEqual(['C', 'A', 'B']);
  });

  it('refuses an order that drops a page', () => {
    const a = createPage(db, 'A');
    createPage(db, 'B');

    expect(() => setPageOrder(db, [a])).toThrow('every page exactly once');
  });
});

describe('page slots', () => {
  it('keeps a slot whose scene or effect no catalog here can vouch for', () => {
    const id = createPage(db, 'A');

    setPageSlot(db, id, 9, { kind: 'effect', name: 'NoSuchEffect' });

    expect(slots(id)).toEqual([{ position: 9, kind: 'effect', name: 'NoSuchEffect' }]);
  });

  it('replaces what a filled slot held', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });

    setPageSlot(db, id, 0, { kind: 'effect', name: 'Blur' });

    expect(slots(id)).toEqual([{ position: 0, kind: 'effect', name: 'Blur' }]);
  });

  it('lets one scene sit in several slots', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });
    setPageSlot(db, id, 1, { kind: 'scene', name: 'Tunnel' });

    expect(slots(id)).toHaveLength(2);
  });

  it('refuses a slot on a page that is not there', () => {
    expect(() => setPageSlot(db, 'ghost', 0, { kind: 'scene', name: 'Tunnel' })).toThrow('ghost');
  });

  it('clears a slot, and shrugs at one already empty', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });

    clearPageSlot(db, id, 0);
    clearPageSlot(db, id, 0);

    expect(slots(id)).toEqual([]);
  });

  it('moves a slot onto an empty position', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });

    movePageSlot(db, id, 0, 12);

    expect(slots(id)).toEqual([{ position: 12, kind: 'scene', name: 'Tunnel' }]);
  });

  it('trades places with a filled position rather than overwriting it', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 0, { kind: 'scene', name: 'Tunnel' });
    setPageSlot(db, id, 5, { kind: 'effect', name: 'Blur' });

    movePageSlot(db, id, 0, 5);

    expect(slots(id)).toEqual([
      { position: 0, kind: 'effect', name: 'Blur' },
      { position: 5, kind: 'scene', name: 'Tunnel' },
    ]);
  });

  it('moves a slot onto another page', () => {
    const a = createPage(db, 'A');
    const b = createPage(db, 'B');
    setPageSlot(db, a, 3, { kind: 'scene', name: 'Tunnel' });

    movePageSlot(db, a, 3, 3, b);

    expect(slots(a)).toEqual([]);
    expect(slots(b)).toEqual([{ position: 3, kind: 'scene', name: 'Tunnel' }]);
  });

  it('trades places across pages too', () => {
    const a = createPage(db, 'A');
    const b = createPage(db, 'B');
    setPageSlot(db, a, 0, { kind: 'scene', name: 'Tunnel' });
    setPageSlot(db, b, 4, { kind: 'effect', name: 'Blur' });

    movePageSlot(db, a, 0, 4, b);

    expect(slots(a)).toEqual([{ position: 0, kind: 'effect', name: 'Blur' }]);
    expect(slots(b)).toEqual([{ position: 4, kind: 'scene', name: 'Tunnel' }]);
  });

  it('refuses a move onto a page that is not there, and leaves the slot where it was', () => {
    const a = createPage(db, 'A');
    setPageSlot(db, a, 0, { kind: 'scene', name: 'Tunnel' });

    expect(() => movePageSlot(db, a, 0, 0, 'ghost')).toThrow('ghost');
    expect(slots(a)).toEqual([{ position: 0, kind: 'scene', name: 'Tunnel' }]);
  });

  it('refuses to move an empty position', () => {
    const id = createPage(db, 'A');
    setPageSlot(db, id, 5, { kind: 'effect', name: 'Blur' });

    expect(() => movePageSlot(db, id, 0, 5)).toThrow('no page slot at 0');
    expect(slots(id)).toEqual([{ position: 5, kind: 'effect', name: 'Blur' }]);
  });
});

describe('seedPages', () => {
  it('lays each page out from its first slot, in the order given', () => {
    seedPages(db, [
      {
        name: 'background',
        entries: [
          { kind: 'scene', name: 'Tunnel' },
          { kind: 'scene', name: 'Stars' },
        ],
      },
      { name: 'overlay', entries: [] },
    ]);

    expect(readPages(db).map(({ name, slots: held }) => ({ name, held }))).toEqual([
      {
        name: 'background',
        held: [
          { position: 0, kind: 'scene', name: 'Tunnel' },
          { position: 1, kind: 'scene', name: 'Stars' },
        ],
      },
      { name: 'overlay', held: [] },
    ]);
  });

  it('carries entries past what one page holds into a numbered page after it', () => {
    seedPages(db, [
      {
        name: 'background',
        entries: Array.from({ length: 513 }, (_, i) => ({ kind: 'scene', name: `S${i}` })),
      },
    ]);

    expect(readPages(db).map(({ name, slots: held }) => [name, held.length])).toEqual([
      ['background', 512],
      ['background 2', 1],
    ]);
    expect(readPages(db)[1]!.slots).toEqual([{ position: 0, kind: 'scene', name: 'S512' }]);
  });

  it('refuses a database that already holds a page, and adds nothing', () => {
    createPage(db, 'Mine');

    expect(() => seedPages(db, [{ name: 'background', entries: [] }])).toThrow('already exist');
    expect(names()).toEqual(['Mine']);
  });
});
