import { describe, expect, it } from 'vitest';
import {
  createRecordReader,
  decodeConfigPayload,
  encodeConfigRecord,
  encodeRecord,
  type StreamRecord,
} from './stream';

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

describe('stream records', () => {
  it('round-trips records whole, split, and joined', () => {
    const records: StreamRecord[] = [
      { kind: 'key', timestamp: 90_000, payload: new Uint8Array([0, 0, 0, 1, 0x65, 9]) },
      { kind: 'delta', timestamp: 93_000, payload: new Uint8Array([0, 0, 0, 1, 0x41]) },
      { kind: 'delta', timestamp: 96_000, payload: new Uint8Array(0) },
    ];
    const bytes = concat(records.map(encodeRecord));
    const seen: StreamRecord[] = [];
    const reader = createRecordReader((r) => seen.push(r));
    reader.push(bytes.subarray(0, 3));
    reader.push(bytes.subarray(3, 20));
    reader.push(bytes.subarray(20));
    expect(seen).toEqual(records);
  });

  it('carries the config as JSON', () => {
    const seen: StreamRecord[] = [];
    createRecordReader((r) => seen.push(r)).push(encodeConfigRecord({ codec: 'avc1.4d001f' }));
    expect(seen[0]!.kind).toBe('config');
    expect(decodeConfigPayload(seen[0]!.payload)).toEqual({ codec: 'avc1.4d001f' });
  });

  it('rejects an unknown kind', () => {
    const bad = encodeRecord({ kind: 'delta', timestamp: 0, payload: new Uint8Array(0) });
    bad[4] = 9;
    expect(() => createRecordReader(() => undefined).push(bad)).toThrow(
      /unknown stream record kind/,
    );
  });
});
