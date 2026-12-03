// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Page } from '../../domain/pages/pages';
import { callHandler, callHandlerWithBody } from '../platform/api-plugin.test-helpers';
import { pagesApiHandler } from './pages-api-plugin';
import { openPagesDb } from './pages-db';

let dir: string;
let db: DatabaseSync;

function post(url: string, body: unknown) {
  return callHandlerWithBody(
    pagesApiHandler(() => db),
    'POST',
    url,
    JSON.stringify(body),
  );
}

async function pagesAfter(url: string, body: unknown): Promise<Page[]> {
  const res = await post(url, body);
  expect(res.status).toBe(200);
  return JSON.parse(res.body) as Page[];
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'vj-pages-api-'));
  db = openPagesDb(join(dir, 'pages.db'));
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('pagesApiHandler', () => {
  it('reads no pages from a new database', () => {
    const res = callHandler(
      pagesApiHandler(() => db),
      'GET',
      '',
    );

    expect(JSON.parse(res.body)).toEqual([]);
  });

  it('answers every mutation with the pages that resulted', async () => {
    const [page] = await pagesAfter('/create', { name: 'Warmup' });
    const id = page!.id;

    await pagesAfter('/slots/set', { page: id, position: 0, kind: 'scene', name: 'Tunnel' });
    await pagesAfter('/slots/set', { page: id, position: 1, kind: 'effect', name: 'Blur' });
    await pagesAfter('/slots/move', { page: id, from: 0, to: 9 });
    await pagesAfter('/slots/clear', { page: id, position: 1 });
    const pages = await pagesAfter('/rename', { id, name: 'Opening' });

    expect(pages).toEqual([
      { id, name: 'Opening', slots: [{ position: 9, kind: 'scene', name: 'Tunnel' }] },
    ]);
  });

  it('reorders and deletes pages', async () => {
    const [a] = await pagesAfter('/create', { name: 'A' });
    const [, b] = await pagesAfter('/create', { name: 'B' });

    const reordered = await pagesAfter('/order', { ids: [b!.id, a!.id] });
    expect(reordered.map((page) => page.name)).toEqual(['B', 'A']);

    const left = await pagesAfter('/delete', { id: b!.id });
    expect(left.map((page) => page.name)).toEqual(['A']);
  });

  it('moves a slot to another page when the move names one', async () => {
    const [a] = await pagesAfter('/create', { name: 'A' });
    const [, b] = await pagesAfter('/create', { name: 'B' });
    await pagesAfter('/slots/set', { page: a!.id, position: 0, kind: 'scene', name: 'Tunnel' });

    const pages = await pagesAfter('/slots/move', { page: a!.id, from: 0, to: 5, toPage: b!.id });

    expect(pages.map((page) => page.slots)).toEqual([
      [],
      [{ position: 5, kind: 'scene', name: 'Tunnel' }],
    ]);
  });

  it.each([
    ['a kind that is neither scene nor effect', { position: 0, kind: 'scheme', name: 'Tunnel' }],
    ['a fractional position', { position: 1.5, kind: 'scene', name: 'Tunnel' }],
    ['a negative position', { position: -1, kind: 'scene', name: 'Tunnel' }],
    [
      'a position past the last row a page can have',
      { position: 512, kind: 'scene', name: 'Tunnel' },
    ],
    ['a blank name', { position: 0, kind: 'scene', name: '' }],
  ])('rejects %s as a 400 and stores nothing', async (_, slot) => {
    const [page] = await pagesAfter('/create', { name: 'A' });

    const res = await post('/slots/set', { page: page!.id, ...slot });

    expect(res.status).toBe(400);
    expect(db.prepare('SELECT COUNT(*) AS count FROM page_slots').get()).toEqual({ count: 0 });
  });

  it('reports a slot aimed at a vanished page as a 500', async () => {
    const res = await post('/slots/set', {
      page: 'ghost',
      position: 0,
      kind: 'scene',
      name: 'Tunnel',
    });

    expect(res.status).toBe(500);
    expect(res.body).toContain('ghost');
  });

  it('has no sync route', () => {
    const res = callHandler(
      pagesApiHandler(() => db),
      'POST',
      '/sync',
    );

    expect(res.nexted).toBe(true);
  });
});
