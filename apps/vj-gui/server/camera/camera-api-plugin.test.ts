// @vitest-environment node
import { EventEmitter } from 'node:events';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { describe, expect, it } from 'vitest';
import {
  createRecordReader,
  decodeConfigPayload,
  type StreamRecord,
} from '../../domain/camera/stream';
import { callHandler, callHandlerWithBody } from '../platform/api-plugin.test-helpers';
import { cameraApiHandler, type CameraApiDeps } from './camera-api-plugin';
import { digestAuthorization } from './digest';
import type { AccessUnit } from './h264';
import type { RtspStreamOptions } from './rtsp';

const CONFIG = { host: '192.0.2.9', username: 'admin', password: 'pw' };
const CHALLENGE = { realm: 'Login to 1234', nonce: 'n1', qop: 'auth' };

const TABLES: Record<string, string> = {
  VideoInMode: 'table.VideoInMode[0].Mode=0\r\ntable.VideoInMode[0].Config[0]=2\r\n',
  VideoColor:
    'table.VideoColor[0][2].Brightness=50\r\ntable.VideoColor[0][2].Contrast=50\r\ntable.VideoColor[0][2].Saturation=50\r\ntable.VideoColor[0][2].Gamma=50\r\n',
  VideoInSharpness: 'table.VideoInSharpness[0][2].Sharpness=50\r\n',
  VideoImageControl: 'table.VideoImageControl[0].Mirror=false\r\n',
  Lighting_V2:
    'table.Lighting_V2[0][2][0].Mode=Auto\r\ntable.Lighting_V2[0][2][0].MiddleLight[0].Light=50\r\n',
};

/** A camera that insists on digest auth, answers reads from TABLES, and OKs writes. */
function fakeCamera(opts: { setReply?: string } = {}) {
  const paths: string[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const path = url.pathname + url.search;
    const auth = new Headers(init?.headers).get('Authorization');
    const cnonce = /cnonce="([^"]*)"/.exec(auth ?? '')?.[1] ?? '';
    if (auth !== digestAuthorization(CHALLENGE, CONFIG, 'GET', path, cnonce)) {
      return new Response('Unauthorized', {
        status: 401,
        headers: { 'WWW-Authenticate': 'Digest realm="Login to 1234", nonce="n1", qop="auth"' },
      });
    }
    paths.push(path);
    if (path.includes('setConfig')) return new Response(opts.setReply ?? 'OK\r\n');
    if (path.includes('ptz.cgi')) return new Response('OK\r\n');
    const name = url.searchParams.get('name')!;
    return new Response(TABLES[name] ?? 'Error\r\n', { status: TABLES[name] ? 200 : 400 });
  };
  return { fetchImpl, paths };
}

function handler(deps: Partial<CameraApiDeps> = {}) {
  return cameraApiHandler({ config: CONFIG, ...deps });
}

describe('cameraApiHandler', () => {
  it('answers 503 until the camera is configured', () => {
    const r = callHandler(handler({ config: undefined }), 'GET', '/settings');
    expect(r.status).toBe(503);
    expect(r.body).toMatch(/VJ_CAMERA_HOST/);
  });

  it('reads settings after a digest round-trip', async () => {
    const camera = fakeCamera();
    const r = await callHandlerWithBody(
      handler({ fetchImpl: camera.fetchImpl }),
      'GET',
      '/settings',
      '',
    );
    expect(r.status).toBe(200);
    expect(JSON.parse(r.body)).toEqual({
      profile: 'general',
      picture: {
        brightness: 50,
        contrast: 50,
        saturation: 50,
        sharpness: 50,
        gamma: 50,
        mirror: false,
      },
      ir: { mode: 'Auto', intensity: 50 },
    });
  });

  it('writes a patch and answers with the settings that resulted', async () => {
    const camera = fakeCamera();
    const r = await callHandlerWithBody(
      handler({ fetchImpl: camera.fetchImpl }),
      'POST',
      '/settings',
      JSON.stringify({ picture: { contrast: 70 } }),
    );
    expect(r.status).toBe(200);
    expect(camera.paths).toContain(
      '/cgi-bin/configManager.cgi?action=setConfig&VideoColor[0][2].Contrast=70',
    );
    expect(JSON.parse(r.body).profile).toBe('general');
  });

  it('rejects a malformed patch before touching the camera', async () => {
    const camera = fakeCamera();
    const r = await callHandlerWithBody(
      handler({ fetchImpl: camera.fetchImpl }),
      'POST',
      '/settings',
      JSON.stringify({ picture: { contrast: 170 } }),
    );
    expect(r.status).toBe(400);
    expect(camera.paths).toEqual([]);
  });

  it('relays a refused write as 502 with the camera reply', async () => {
    const camera = fakeCamera({ setReply: 'Error\r\n' });
    const r = await callHandlerWithBody(
      handler({ fetchImpl: camera.fetchImpl }),
      'POST',
      '/settings',
      JSON.stringify({ ir: { mode: 'Off' } }),
    );
    expect(r.status).toBe(502);
    expect(r.body).toMatch(/refused/);
  });

  it('drives PTZ at speed 1 through arg2', async () => {
    const camera = fakeCamera();
    const r = await callHandlerWithBody(
      handler({ fetchImpl: camera.fetchImpl }),
      'POST',
      '/ptz',
      JSON.stringify({ direction: 'Left', action: 'start' }),
    );
    expect(r.status).toBe(200);
    expect(camera.paths).toEqual([
      '/cgi-bin/ptz.cgi?action=start&channel=0&code=Left&arg1=0&arg2=1&arg3=0',
    ]);
  });

  it('passes unknown routes on', () => {
    expect(callHandler(handler(), 'GET', '/nope').nexted).toBe(true);
  });
});

function streamResponse() {
  const records: StreamRecord[] = [];
  const reader = createRecordReader((r) => records.push(r));
  const res = new EventEmitter() as ServerResponse & EventEmitter;
  const state = {
    status: 0,
    headers: {} as Record<string, string>,
    ended: false,
    needDrain: false,
    body: undefined as string | undefined,
  };
  Object.assign(res, {
    writeHead(status: number, headers: Record<string, string>) {
      state.status = status;
      state.headers = headers;
    },
    flushHeaders() {},
    setHeader() {},
    write(chunk: Uint8Array) {
      reader.push(chunk);
      return true;
    },
    end(body?: string) {
      if (body) state.body = body;
      state.ended = true;
    },
  });
  Object.defineProperties(res, {
    statusCode: { set: (v: number) => (state.status = v), get: () => state.status },
    writableNeedDrain: { get: () => state.needDrain },
  });
  return { res, records, state };
}

const SPS = new Uint8Array([0x67, 0x42, 0x00, 0x1e]);

function au(keyframe: boolean, timestamp: number): AccessUnit {
  return {
    data: new Uint8Array([0, 0, 0, 1, keyframe ? 0x65 : 0x41]),
    keyframe,
    timestamp,
    ...(keyframe ? { sps: SPS } : {}),
  };
}

describe('GET /stream', () => {
  function fakeStream() {
    const opened: RtspStreamOptions[] = [];
    let closed = 0;
    const openStream = async (options: RtspStreamOptions) => {
      opened.push(options);
      return {
        video: { codec: 'H264', payloadType: 96, control: '', parameterSets: [] },
        close: () => closed++,
      };
    };
    return { openStream, opened, closed: () => closed };
  }

  it('asks for the named stream and starts relaying at the first keyframe', async () => {
    const fake = fakeStream();
    const { res, records, state } = streamResponse();
    await handler({ openStream: fake.openStream })(
      { method: 'GET', url: '/stream?subtype=sub' } as IncomingMessage,
      res,
      () => undefined,
    );
    expect(fake.opened[0]!.url).toBe('rtsp://192.0.2.9:554/cam/realmonitor?channel=1&subtype=1');
    expect(fake.opened[0]!.credentials).toEqual(CONFIG);
    expect(state.status).toBe(200);
    expect(state.headers['Content-Type']).toBe('application/octet-stream');

    const deliver = fake.opened[0]!.onAccessUnit;
    deliver(au(false, 10));
    deliver(au(true, 20));
    deliver(au(false, 30));
    expect(records.map((r) => r.kind)).toEqual(['config', 'key', 'delta']);
    expect(decodeConfigPayload(records[0]!.payload)).toEqual({ codec: 'avc1.42001e' });
    expect(records[1]!.timestamp).toBe(20);

    state.needDrain = true;
    deliver(au(false, 40));
    state.needDrain = false;
    deliver(au(false, 50));
    deliver(au(true, 60));
    expect(records.map((r) => r.timestamp)).toEqual([0, 20, 30, 60]);

    res.emit('close');
    expect(fake.closed()).toBe(1);
    fake.opened[0]!.onEnd();
    expect(state.ended).toBe(true);
  });

  it('closes a stream whose browser left while it was still opening', async () => {
    const fake = fakeStream();
    const { res, records, state } = streamResponse();
    const opening = fake.openStream;
    await handler({
      openStream: async (options) => {
        res.emit('close');
        return opening(options);
      },
    })({ method: 'GET', url: '/stream?subtype=main' } as IncomingMessage, res, () => undefined);
    expect(fake.closed()).toBe(1);
    expect(state.status).toBe(0);
    fake.opened[0]!.onAccessUnit(au(true, 10));
    expect(records).toEqual([]);
  });

  it('answers 502 when the camera will not stream', async () => {
    const { res, state } = streamResponse();
    await handler({
      openStream: async () => {
        throw new Error('RTSP DESCRIBE failed: 401 Unauthorized');
      },
    })({ method: 'GET', url: '/stream?subtype=main' } as IncomingMessage, res, () => undefined);
    expect(state.status).toBe(502);
    expect(state.body).toMatch(/401/);
  });

  it('rejects an unknown subtype', async () => {
    const { res, state } = streamResponse();
    await handler()(
      { method: 'GET', url: '/stream?subtype=4k' } as IncomingMessage,
      res,
      () => undefined,
    );
    expect(state.status).toBe(400);
  });
});
