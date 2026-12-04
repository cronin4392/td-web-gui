import { describe, expect, it } from 'vitest';
import { entryForTox, isPages, pageRows, type Page } from './pages';

function pageWith(...positions: number[]): Page {
  return {
    id: 'p',
    name: 'Page',
    slots: positions.map((position) => ({ position, kind: 'scene', name: 'Tunnel' })),
  };
}

describe('pageRows', () => {
  it('gives an empty page one row to paste into', () => {
    expect(pageRows(pageWith())).toBe(1);
  });

  it('keeps one empty row under the last filled one', () => {
    expect(pageRows(pageWith(0))).toBe(2);
    expect(pageRows(pageWith(7))).toBe(2);
    expect(pageRows(pageWith(8))).toBe(3);
    expect(pageRows(pageWith(2, 30))).toBe(5);
  });

  it('stops at the last row a page can have', () => {
    expect(pageRows(pageWith(511))).toBe(64);
  });
});

describe('isPages', () => {
  it('accepts pages holding scenes and effects', () => {
    expect(
      isPages([
        { id: 'p', name: 'Page', slots: [{ position: 0, kind: 'effect', name: 'Blur' }] },
        { id: 'q', name: 'Empty', slots: [] },
      ]),
    ).toBe(true);
  });

  it('rejects a slot of an unknown kind', () => {
    expect(
      isPages([{ id: 'p', name: 'Page', slots: [{ position: 0, kind: 'scheme', name: 'Blur' }] }]),
    ).toBe(false);
  });

  it('rejects a slot past the last row a page can have', () => {
    expect(
      isPages([{ id: 'p', name: 'Page', slots: [{ position: 512, kind: 'scene', name: 'Blur' }] }]),
    ).toBe(false);
  });

  it('rejects a scene catalog', () => {
    expect(isPages({ scenes: [], tags: [] })).toBe(false);
  });
});

describe('entryForTox', () => {
  const catalogs = {
    scenes: [{ name: 'Tunnel', path: 'C:/Scenes/Tunnel/Tunnel.tox' }],
    effects: [{ name: 'Blur', path: 'C:/Effects/3 Effect/Blur/Blur.tox' }],
  };

  it('names the scene or effect a tox path belongs to', () => {
    expect(entryForTox('C:/Scenes/Tunnel/Tunnel.tox', catalogs)).toEqual({
      kind: 'scene',
      name: 'Tunnel',
    });
    expect(entryForTox('C:/Effects/3 Effect/Blur/Blur.tox', catalogs)).toEqual({
      kind: 'effect',
      name: 'Blur',
    });
  });

  it('matches whatever separators and case TD reports', () => {
    expect(entryForTox('c:\\scenes\\Tunnel\\tunnel.tox', catalogs)).toEqual({
      kind: 'scene',
      name: 'Tunnel',
    });
  });

  it('finds nothing for a tox in neither catalog', () => {
    expect(entryForTox('C:/Loader/0Blank.tox', catalogs)).toBeUndefined();
    expect(
      entryForTox('', { scenes: [{ name: 'Pathless', path: '' }], effects: [] }),
    ).toBeUndefined();
  });
});
