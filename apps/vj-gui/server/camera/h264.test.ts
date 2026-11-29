// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  avcCodecString,
  createH264Depacketizer,
  parseSpropParameterSets,
  type AccessUnit,
} from './h264';

const SPS = new Uint8Array([0x67, 0x4d, 0x00, 0x1f, 0xaa]);
const PPS = new Uint8Array([0x68, 0xee, 0x3c, 0x80]);
const IDR = new Uint8Array([0x65, 0x88, 0x84, 0x00, 0x11]);
const SLICE = new Uint8Array([0x41, 0x9a, 0x02]);
const SC = [0, 0, 0, 1];

function rtp(payload: number[] | Uint8Array, opts: { ts: number; marker?: boolean; seq?: number }) {
  const header = Buffer.alloc(12);
  header[0] = 0x80;
  header[1] = (opts.marker ? 0x80 : 0) | 96;
  header.writeUInt16BE(opts.seq ?? 0, 2);
  header.writeUInt32BE(opts.ts, 4);
  return new Uint8Array(Buffer.concat([header, Buffer.from(payload)]));
}

function collect() {
  const units: AccessUnit[] = [];
  const dp = createH264Depacketizer((au) => units.push(au));
  return { units, dp };
}

describe('createH264Depacketizer', () => {
  it('groups single NAL units into an access unit at the marker', () => {
    const { units, dp } = collect();
    dp.push(rtp(SPS, { ts: 100 }));
    dp.push(rtp(PPS, { ts: 100 }));
    dp.push(rtp(IDR, { ts: 100, marker: true }));
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({ keyframe: true, timestamp: 100, sps: SPS });
    expect([...units[0]!.data]).toEqual([...SC, ...SPS, ...SC, ...PPS, ...SC, ...IDR]);
  });

  it('closes an access unit when the timestamp changes without a marker', () => {
    const { units, dp } = collect();
    dp.push(rtp(SLICE, { ts: 100 }));
    dp.push(rtp(SLICE, { ts: 200 }));
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({ keyframe: false, timestamp: 100 });
    expect(units[0]!.sps).toBeUndefined();
  });

  it('unpacks STAP-A aggregates', () => {
    const { units, dp } = collect();
    const stap = [24, 0, SPS.length, ...SPS, 0, PPS.length, ...PPS];
    dp.push(rtp(stap, { ts: 5 }));
    dp.push(rtp(IDR, { ts: 5, marker: true }));
    expect([...units[0]!.data]).toEqual([...SC, ...SPS, ...SC, ...PPS, ...SC, ...IDR]);
  });

  it('reassembles FU-A fragments and drops a fragment run with no start', () => {
    const { units, dp } = collect();
    const indicator = 0x60 | 28;
    dp.push(rtp([indicator, 0x40 | 5, 9, 9], { ts: 1 }));
    dp.push(rtp([indicator, 0x80 | 5, 0x88, 0x84], { ts: 7 }));
    dp.push(rtp([indicator, 5, 0x00], { ts: 7 }));
    dp.push(rtp([indicator, 0x40 | 5, 0x11], { ts: 7, marker: true }));
    expect(units).toHaveLength(0);
    dp.push(rtp(SPS, { ts: 9 }));
    dp.push(rtp(PPS, { ts: 9 }));
    dp.push(rtp([indicator, 0x80 | 5, 0x88, 0x84], { ts: 9 }));
    dp.push(rtp([indicator, 0x40 | 5, 0x00, 0x11], { ts: 9, marker: true }));
    expect(units).toHaveLength(1);
    expect([...units[0]!.data]).toEqual([...SC, ...SPS, ...SC, ...PPS, ...SC, ...IDR]);
  });

  it('prepends the remembered SPS and PPS to a keyframe sent without them', () => {
    const units: AccessUnit[] = [];
    const dp = createH264Depacketizer((au) => units.push(au), [SPS, PPS]);
    dp.push(rtp(IDR, { ts: 3, marker: true }));
    expect([...units[0]!.data]).toEqual([...SC, ...SPS, ...SC, ...PPS, ...SC, ...IDR]);
    expect(units[0]!.sps).toEqual(SPS);
  });

  it('withholds a keyframe until it has parameter sets for it', () => {
    const { units, dp } = collect();
    dp.push(rtp(IDR, { ts: 3, marker: true }));
    expect(units).toHaveLength(0);
  });

  it('skips CSRCs, header extensions and padding', () => {
    const { units, dp } = collect();
    const packet = rtp(SLICE, { ts: 4, marker: true });
    const withExtras = Buffer.concat([
      Buffer.from([0xb1, packet[1]!]),
      Buffer.from(packet.subarray(2, 12)),
      Buffer.from([1, 2, 3, 4]),
      Buffer.from([0xbe, 0xde, 0, 1, 0, 0, 0, 0]),
      Buffer.from(SLICE),
      Buffer.from([0, 2]),
    ]);
    dp.push(new Uint8Array(withExtras));
    expect([...units[0]!.data]).toEqual([...SC, ...SLICE]);
  });

  it('ignores anything that is not RTP version 2', () => {
    const { units, dp } = collect();
    const packet = rtp(SLICE, { ts: 4, marker: true });
    packet[0] = 0x40;
    dp.push(packet);
    expect(units).toHaveLength(0);
  });
});

describe('parameter sets', () => {
  it('decodes sprop-parameter-sets', () => {
    const sets = parseSpropParameterSets(
      `${Buffer.from(SPS).toString('base64')},${Buffer.from(PPS).toString('base64')}`,
    );
    expect(sets).toEqual([SPS, PPS]);
  });

  it('names the codec from the SPS', () => {
    expect(avcCodecString(SPS)).toBe('avc1.4d001f');
  });
});
