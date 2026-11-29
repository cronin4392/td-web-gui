import { describe, expect, it } from 'vitest';
import type { PtzRequest } from '@domain/camera/camera';
import { createPtzHold } from './ptz-hold';

function hold() {
  const sent: PtzRequest[] = [];
  return { sent, hold: createPtzHold((r) => sent.push(r)) };
}

describe('createPtzHold', () => {
  it('starts on press and stops on release', () => {
    const { sent, hold: h } = hold();
    h.press('Up');
    h.release('Up');
    expect(sent).toEqual([
      { direction: 'Up', action: 'start' },
      { direction: 'Up', action: 'stop' },
    ]);
  });

  it('ignores a repeated press and a release of something not held', () => {
    const { sent, hold: h } = hold();
    h.press('Left');
    h.press('Left');
    h.release('Right');
    expect(sent).toHaveLength(1);
  });

  it('re-sends the direction still held when the other lets go', () => {
    const { sent, hold: h } = hold();
    h.press('Up');
    h.press('Left');
    h.release('Left');
    expect(sent.slice(2)).toEqual([
      { direction: 'Left', action: 'stop' },
      { direction: 'Up', action: 'start' },
    ]);
    expect(h.held()).toEqual(['Up']);
  });

  it('releaseAll sends one stop and clears', () => {
    const { sent, hold: h } = hold();
    h.press('Up');
    h.press('Down');
    h.releaseAll();
    expect(sent.at(-1)).toEqual({ direction: 'Down', action: 'stop' });
    expect(sent).toHaveLength(3);
    expect(h.held()).toEqual([]);
    h.releaseAll();
    expect(sent).toHaveLength(3);
  });
});
