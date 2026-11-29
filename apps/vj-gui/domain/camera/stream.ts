/**
 * The wire between the server's RTSP relay and the browser's decoder: a byte
 * stream of records, each a 4-byte big-endian length, a kind byte, a 4-byte
 * 90 kHz timestamp, and the payload. The first record is `config`; every
 * `key` carries its SPS and PPS in Annex B form, so a decoder can start there.
 */

export type StreamRecordKind = 'config' | 'key' | 'delta';

export interface StreamRecord {
  kind: StreamRecordKind;
  timestamp: number;
  payload: Uint8Array;
}

export interface StreamConfig {
  codec: string;
}

const KIND_CODES: Record<StreamRecordKind, number> = { config: 0, key: 1, delta: 2 };
const KINDS_BY_CODE = new Map(
  Object.entries(KIND_CODES).map(([k, v]) => [v, k as StreamRecordKind]),
);

const HEADER = 4;
const PREAMBLE = 5;

export function encodeRecord(record: StreamRecord): Uint8Array {
  const out = new Uint8Array(HEADER + PREAMBLE + record.payload.length);
  const view = new DataView(out.buffer);
  view.setUint32(0, PREAMBLE + record.payload.length);
  out[HEADER] = KIND_CODES[record.kind];
  view.setUint32(HEADER + 1, record.timestamp >>> 0);
  out.set(record.payload, HEADER + PREAMBLE);
  return out;
}

export function encodeConfigRecord(config: StreamConfig): Uint8Array {
  return encodeRecord({
    kind: 'config',
    timestamp: 0,
    payload: new TextEncoder().encode(JSON.stringify(config)),
  });
}

export function decodeConfigPayload(payload: Uint8Array): StreamConfig {
  const parsed: unknown = JSON.parse(new TextDecoder().decode(payload));
  if (
    typeof parsed !== 'object' ||
    parsed === null ||
    typeof (parsed as { codec?: unknown }).codec !== 'string'
  ) {
    throw new Error('malformed stream config');
  }
  return { codec: (parsed as { codec: string }).codec };
}

/** Feed it chunks as they arrive; it calls back once per whole record. */
export function createRecordReader(onRecord: (record: StreamRecord) => void): {
  push: (chunk: Uint8Array) => void;
} {
  let pending: Uint8Array = new Uint8Array(0);

  return {
    push(chunk) {
      if (pending.length === 0) pending = chunk;
      else {
        const joined = new Uint8Array(pending.length + chunk.length);
        joined.set(pending);
        joined.set(chunk, pending.length);
        pending = joined;
      }
      let offset = 0;
      while (pending.length - offset >= HEADER) {
        const view = new DataView(pending.buffer, pending.byteOffset + offset);
        const length = view.getUint32(0);
        if (pending.length - offset < HEADER + length) break;
        const code = pending[offset + HEADER]!;
        const kind = KINDS_BY_CODE.get(code);
        if (!kind) throw new Error(`unknown stream record kind ${code}`);
        onRecord({
          kind,
          timestamp: view.getUint32(HEADER + 1),
          payload: pending.slice(offset + HEADER + PREAMBLE, offset + HEADER + length),
        });
        offset += HEADER + length;
      }
      if (offset > 0) pending = pending.slice(offset);
    },
  };
}
