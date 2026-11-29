// @vitest-environment node
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { digestAuthorization } from './digest';
import type { AccessUnit } from './h264';
import {
  createRtspReader,
  openRtspStream,
  parseRtspResponse,
  parseSdp,
  resolveControl,
  type RtspResponse,
} from './rtsp';

const SPS = Buffer.from([0x67, 0x42, 0x00, 0x1e, 0xab]);
const PPS = Buffer.from([0x68, 0xce, 0x38, 0x80]);
const IDR = Buffer.from([0x65, 0x88, 0x80]);

const SDP = [
  'v=0',
  'o=- 2252 2252 IN IP4 0.0.0.0',
  's=Media Server',
  'm=audio 0 RTP/AVP 97',
  'a=rtpmap:97 MPEG4-GENERIC/16000',
  'a=control:trackID=1',
  'm=video 0 RTP/AVP 96',
  'a=rtpmap:96 H264/90000',
  `a=fmtp:96 packetization-mode=1;profile-level-id=42001e;sprop-parameter-sets=${SPS.toString('base64')},${PPS.toString('base64')}`,
  'a=control:trackID=0',
  '',
].join('\r\n');

describe('parseRtspResponse', () => {
  it('reads the status, lower-cased headers, and body', () => {
    const r = parseRtspResponse(
      'RTSP/1.0 200 OK\r\nCSeq: 2\r\nContent-Base: rtsp://c/x/\r\n\r\nv=0\r\n',
    );
    expect(r.status).toBe(200);
    expect(r.reason).toBe('OK');
    expect(r.headers.get('content-base')).toBe('rtsp://c/x/');
    expect(r.body).toBe('v=0\r\n');
  });

  it('keeps a body that contains a blank line whole', () => {
    const r = parseRtspResponse(
      'RTSP/1.0 200 OK\r\nCSeq: 2\r\n\r\nv=0\r\n\r\nm=video 0 RTP/AVP 96\r\n',
    );
    expect(r.body).toBe('v=0\r\n\r\nm=video 0 RTP/AVP 96\r\n');
  });

  it('rejects a non-RTSP line', () => {
    expect(() => parseRtspResponse('HTTP/1.1 200 OK\r\n\r\n')).toThrow(/malformed/);
  });
});

describe('parseSdp', () => {
  it('picks the video track with its control URL and parameter sets', () => {
    const video = parseSdp(SDP, 'rtsp://cam:554/cam/realmonitor?channel=1&subtype=1/');
    expect(video).toMatchObject({
      codec: 'H264',
      payloadType: 96,
      control: 'rtsp://cam:554/cam/realmonitor?channel=1&subtype=1/trackID=0',
    });
    expect(video!.parameterSets).toEqual([new Uint8Array(SPS), new Uint8Array(PPS)]);
  });

  it('returns nothing without a video track', () => {
    expect(parseSdp('v=0\r\nm=audio 0 RTP/AVP 97\r\n', 'rtsp://cam/')).toBeUndefined();
  });

  it('resolves absolute, relative, and wildcard control attributes', () => {
    expect(resolveControl('rtsp://cam/a', 'rtsp://cam/b')).toBe('rtsp://cam/b');
    expect(resolveControl('rtsp://cam/a', 'trackID=0')).toBe('rtsp://cam/a/trackID=0');
    expect(resolveControl('rtsp://cam/a/', 'trackID=0')).toBe('rtsp://cam/a/trackID=0');
    expect(resolveControl('rtsp://cam/a', '*')).toBe('rtsp://cam/a');
  });
});

describe('createRtspReader', () => {
  it('separates interleaved packets from replies across chunk boundaries', () => {
    const packets: [number, Buffer][] = [];
    const replies: RtspResponse[] = [];
    const reader = createRtspReader({
      onInterleaved: (ch, p) => packets.push([ch, p]),
      onResponse: (r) => replies.push(r),
    });
    const reply = Buffer.from('RTSP/1.0 200 OK\r\nCSeq: 9\r\nContent-Length: 3\r\n\r\nabc');
    const packet = Buffer.from([0x24, 0, 0, 2, 7, 8]);
    const all = Buffer.concat([packet, reply, packet]);
    for (let i = 0; i < all.length; i += 5) reader.push(all.subarray(i, i + 5));
    expect(packets).toEqual([
      [0, Buffer.from([7, 8])],
      [0, Buffer.from([7, 8])],
    ]);
    expect(replies).toHaveLength(1);
    expect(replies[0]!.body).toBe('abc');
  });
});

interface FakeCamera {
  server: Server;
  url: string;
  requests: string[];
  sockets: Socket[];
}

function startFakeCamera(opts: {
  password: string;
  sessionTimeout?: number;
  rechallengeOn?: string;
}): Promise<FakeCamera> {
  const camera: FakeCamera = { server: createServer(), url: '', requests: [], sockets: [] };
  const realm = 'Login to 1234';
  let nonce = 'abc123';
  camera.server.on('connection', (socket) => {
    camera.sockets.push(socket);
    socket.on('error', () => undefined);
    let pending = '';
    socket.on('data', (chunk: Buffer) => {
      pending += chunk.toString('latin1');
      for (;;) {
        const end = pending.indexOf('\r\n\r\n');
        if (end < 0) return;
        const text = pending.slice(0, end);
        pending = pending.slice(end + 4);
        camera.requests.push(text);
        const [requestLine = '', ...lines] = text.split('\r\n');
        const [method = '', uri = ''] = requestLine.split(' ');
        const header = (name: string) =>
          lines
            .find((l) => l.toLowerCase().startsWith(`${name.toLowerCase()}:`))
            ?.split(/:(.*)/)[1]
            ?.trim();
        const cseq = header('CSeq');
        if (method === opts.rechallengeOn) {
          opts.rechallengeOn = undefined;
          nonce = 'def456';
        }
        const authorized =
          header('Authorization') ===
          digestAuthorization(
            { realm, nonce },
            { username: 'admin', password: opts.password },
            method,
            uri,
          );
        if (!authorized) {
          socket.write(
            `RTSP/1.0 401 Unauthorized\r\nCSeq: ${cseq}\r\nWWW-Authenticate: Digest realm="${realm}", nonce="${nonce}"\r\n\r\n`,
          );
          continue;
        }
        if (method === 'DESCRIBE') {
          socket.write(
            `RTSP/1.0 200 OK\r\nCSeq: ${cseq}\r\nContent-Base: ${uri}/\r\nContent-Type: application/sdp\r\nContent-Length: ${Buffer.byteLength(SDP)}\r\n\r\n${SDP}`,
          );
        } else if (method === 'SETUP') {
          socket.write(
            `RTSP/1.0 200 OK\r\nCSeq: ${cseq}\r\nSession: 77;timeout=${opts.sessionTimeout ?? 60}\r\nTransport: RTP/AVP/TCP;unicast;interleaved=2-3\r\n\r\n`,
          );
        } else if (method === 'PLAY') {
          socket.write(`RTSP/1.0 200 OK\r\nCSeq: ${cseq}\r\nSession: 77\r\n\r\n`);
          socket.write(interleaved(2, rtpPacket(SPS, 1000, false)));
          socket.write(interleaved(3, Buffer.from([0x80, 0xc8, 0, 0])));
          socket.write(interleaved(2, rtpPacket(PPS, 1000, false)));
          socket.write(interleaved(2, rtpPacket(IDR, 1000, true)));
        } else {
          socket.write(`RTSP/1.0 200 OK\r\nCSeq: ${cseq}\r\nSession: 77\r\n\r\n`);
        }
      }
    });
  });
  return new Promise((resolve) => {
    camera.server.listen(0, '127.0.0.1', () => {
      const { port } = camera.server.address() as AddressInfo;
      camera.url = `rtsp://127.0.0.1:${port}/cam/realmonitor?channel=1&subtype=1`;
      resolve(camera);
    });
  });
}

function rtpPacket(nal: Buffer, ts: number, marker: boolean): Buffer {
  const header = Buffer.alloc(12);
  header[0] = 0x80;
  header[1] = (marker ? 0x80 : 0) | 96;
  header.writeUInt32BE(ts, 4);
  return Buffer.concat([header, nal]);
}

function interleaved(channel: number, payload: Buffer): Buffer {
  const head = Buffer.from([0x24, channel, 0, 0]);
  head.writeUInt16BE(payload.length, 2);
  return Buffer.concat([head, payload]);
}

let camera: FakeCamera | undefined;

afterEach(async () => {
  if (!camera) return;
  for (const s of camera.sockets) s.destroy();
  const server = camera.server;
  camera = undefined;
  await new Promise((r) => server.close(r));
});

describe('openRtspStream', () => {
  it('authenticates, sets up the video track, and delivers access units', async () => {
    camera = await startFakeCamera({ password: 'pw' });
    const units: AccessUnit[] = [];
    let gotUnit!: () => void;
    const received = new Promise<void>((r) => (gotUnit = r));
    const stream = await openRtspStream({
      url: camera.url,
      credentials: { username: 'admin', password: 'pw' },
      onAccessUnit: (au) => {
        units.push(au);
        gotUnit();
      },
      onEnd: () => undefined,
    });
    await received;

    expect(stream.video.control).toBe(`${camera.url}/trackID=0`);
    expect(units).toHaveLength(1);
    expect(units[0]).toMatchObject({ keyframe: true, timestamp: 1000 });
    expect(Buffer.from(units[0]!.data)).toEqual(
      Buffer.concat([
        Buffer.from([0, 0, 0, 1]),
        SPS,
        Buffer.from([0, 0, 0, 1]),
        PPS,
        Buffer.from([0, 0, 0, 1]),
        IDR,
      ]),
    );

    const methods = camera.requests.map((r) => r.split(' ')[0]);
    expect(methods).toEqual(['DESCRIBE', 'DESCRIBE', 'SETUP', 'PLAY']);
    expect(camera.requests[2]).toContain('Transport: RTP/AVP/TCP;unicast;interleaved=0-1');
    expect(camera.requests[3]).toContain('Session: 77');

    stream.close();
    await new Promise((r) => setTimeout(r, 20));
    expect(camera.requests.at(-1)).toMatch(/^TEARDOWN/);
  });

  it('rejects when the login is wrong', async () => {
    camera = await startFakeCamera({ password: 'other' });
    await expect(
      openRtspStream({
        url: camera.url,
        credentials: { username: 'admin', password: 'pw' },
        onAccessUnit: () => undefined,
        onEnd: () => undefined,
      }),
    ).rejects.toThrow(/DESCRIBE failed: 401/);
  });

  it('reports the end when the camera drops the connection', async () => {
    camera = await startFakeCamera({ password: 'pw' });
    const ended = new Promise<Error | undefined>((resolve) => {
      void openRtspStream({
        url: camera!.url,
        credentials: { username: 'admin', password: 'pw' },
        onAccessUnit: () => undefined,
        onEnd: resolve,
      }).then(() => camera!.sockets[0]!.destroy());
    });
    await expect(ended).resolves.toBeUndefined();
  });

  it('answers a fresh challenge partway through the session', async () => {
    camera = await startFakeCamera({ password: 'pw', rechallengeOn: 'PLAY' });
    const stream = await openRtspStream({
      url: camera.url,
      credentials: { username: 'admin', password: 'pw' },
      onAccessUnit: () => undefined,
      onEnd: () => undefined,
    });
    expect(camera.requests.map((r) => r.split(' ')[0])).toEqual([
      'DESCRIBE',
      'DESCRIBE',
      'SETUP',
      'PLAY',
      'PLAY',
    ]);
    expect(camera.requests.at(-1)).toContain('nonce="def456"');
    stream.close();
  });

  it('keeps the session alive at half its timeout', async () => {
    camera = await startFakeCamera({ password: 'pw', sessionTimeout: 1 });
    const stream = await openRtspStream({
      url: camera.url,
      credentials: { username: 'admin', password: 'pw' },
      onAccessUnit: () => undefined,
      onEnd: () => undefined,
    });
    await new Promise((r) => setTimeout(r, 700));
    stream.close();
    expect(camera.requests.some((r) => r.startsWith('GET_PARAMETER'))).toBe(true);
  });
});
