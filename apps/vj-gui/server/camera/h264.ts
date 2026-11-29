export interface AccessUnit {
  /** Annex B: every NAL unit behind a 4-byte start code. */
  data: Uint8Array;
  keyframe: boolean;
  /** RTP clock, 90 kHz. */
  timestamp: number;
  /** The SPS a keyframe was coded against, so a relay can name the codec. */
  sps?: Uint8Array;
}

const NAL_IDR = 5;
const NAL_SPS = 7;
const NAL_PPS = 8;
const NAL_STAP_A = 24;
const NAL_FU_A = 28;
const START_CODE = new Uint8Array([0, 0, 0, 1]);

const nalType = (nal: Uint8Array) => nal[0]! & 0x1f;

export function parseSpropParameterSets(value: string): Uint8Array[] {
  return value
    .split(',')
    .filter(Boolean)
    .map((set) => new Uint8Array(Buffer.from(set, 'base64')));
}

/** `avc1.PPCCLL` from the SPS profile, constraint, and level bytes. */
export function avcCodecString(sps: Uint8Array): string {
  const hex = (b: number) => b.toString(16).padStart(2, '0');
  return `avc1.${hex(sps[1]!)}${hex(sps[2]!)}${hex(sps[3]!)}`;
}

function annexB(nals: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(nals.reduce((n, nal) => n + START_CODE.length + nal.length, 0));
  let at = 0;
  for (const nal of nals) {
    out.set(START_CODE, at);
    out.set(nal, at + START_CODE.length);
    at += START_CODE.length + nal.length;
  }
  return out;
}

/** RFC 6184 depacketizer: single NAL units, STAP-A, and FU-A, grouped into
 * access units by RTP timestamp and the marker bit. */
export function createH264Depacketizer(
  onAccessUnit: (au: AccessUnit) => void,
  parameterSets: Uint8Array[] = [],
): { push: (rtp: Uint8Array) => void } {
  let sps = parameterSets.find((nal) => nalType(nal) === NAL_SPS);
  let pps = parameterSets.find((nal) => nalType(nal) === NAL_PPS);
  let current: { timestamp: number; nals: Uint8Array[] } | undefined;
  let fragments: Uint8Array[] | undefined;

  function emit(): void {
    if (!current) return;
    const { timestamp, nals } = current;
    current = undefined;
    if (nals.length === 0) return;
    const keyframe = nals.some((nal) => nalType(nal) === NAL_IDR);
    if (keyframe && !nals.some((nal) => nalType(nal) === NAL_SPS)) {
      if (!sps || !pps) return;
      nals.unshift(sps, pps);
    }
    onAccessUnit({ data: annexB(nals), keyframe, timestamp, ...(keyframe && sps ? { sps } : {}) });
  }

  function addNal(nal: Uint8Array, timestamp: number): void {
    if (nal.length === 0) return;
    const type = nalType(nal);
    if (type === NAL_SPS) sps = nal;
    else if (type === NAL_PPS) pps = nal;
    if (current && current.timestamp !== timestamp) emit();
    current ??= { timestamp, nals: [] };
    current.nals.push(nal);
  }

  return {
    push(rtp) {
      if (rtp.length < 12 || rtp[0]! >> 6 !== 2) return;
      const csrcCount = rtp[0]! & 0x0f;
      const hasExtension = (rtp[0]! & 0x10) !== 0;
      const padding = (rtp[0]! & 0x20) !== 0 ? rtp[rtp.length - 1]! : 0;
      const marker = (rtp[1]! & 0x80) !== 0;
      const view = new DataView(rtp.buffer, rtp.byteOffset, rtp.byteLength);
      const timestamp = view.getUint32(4);
      let offset = 12 + csrcCount * 4;
      if (hasExtension) offset += 4 + view.getUint16(offset + 2) * 4;
      const payload = rtp.subarray(offset, rtp.length - padding);
      if (payload.length === 0) return;

      const type = nalType(payload);
      if (type >= 1 && type <= 23) {
        addNal(payload, timestamp);
      } else if (type === NAL_STAP_A) {
        let at = 1;
        while (at + 2 <= payload.length) {
          const size = (payload[at]! << 8) | payload[at + 1]!;
          addNal(payload.subarray(at + 2, at + 2 + size), timestamp);
          at += 2 + size;
        }
      } else if (type === NAL_FU_A && payload.length >= 2) {
        const header = payload[1]!;
        if (header & 0x80) fragments = [new Uint8Array([(payload[0]! & 0xe0) | (header & 0x1f)])];
        if (!fragments) return;
        fragments.push(payload.subarray(2));
        if (header & 0x40) {
          addNal(Buffer.concat(fragments), timestamp);
          fragments = undefined;
        }
      }
      if (marker) emit();
    },
  };
}
