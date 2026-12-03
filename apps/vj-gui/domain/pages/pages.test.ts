import { describe, expect, it } from 'vitest';
import { isPages, pageRows, type Page } from './pages';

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
