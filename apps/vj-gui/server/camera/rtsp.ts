import { connect, type Socket } from 'node:net';
import {
  digestAuthorization,
  parseDigestChallenge,
  type Credentials,
  type DigestChallenge,
} from './digest';
import { createH264Depacketizer, parseSpropParameterSets, type AccessUnit } from './h264';

export interface RtspResponse {
  status: number;
  reason: string;
  headers: Map<string, string>;
  body: string;
}

export function parseRtspResponse(text: string): RtspResponse {
  const split = text.indexOf('\r\n\r\n');
  const head = split < 0 ? text : text.slice(0, split);
  const body = split < 0 ? '' : text.slice(split + 4);
  const [statusLine = '', ...headerLines] = head.split('\r\n');
  const m = /^RTSP\/1\.0 (\d{3}) ?(.*)$/.exec(statusLine);
  if (!m) throw new Error(`malformed RTSP status line: ${statusLine}`);
  const headers = new Map<string, string>();
  for (const line of headerLines) {
    const colon = line.indexOf(':');
    if (colon > 0)
      headers.set(line.slice(0, colon).trim().toLowerCase(), line.slice(colon + 1).trim());
  }
  return { status: Number(m[1]), reason: m[2]!, headers, body };
}

export interface SdpVideo {
  codec: string;
  payloadType: number;
  control: string;
  parameterSets: Uint8Array[];
}

export function resolveControl(base: string, control: string): string {
  if (control === '*' || control === '') return base;
  if (/^[a-z]+:\/\//i.test(control)) return control;
  return base.endsWith('/') ? base + control : `${base}/${control}`;
}

/** The first `m=video` section: its codec, control URL, and any in-band
 * parameter sets. `base` is the Content-Base the DESCRIBE answered with. */
export function parseSdp(sdp: string, base: string): SdpVideo | undefined {
  const sections = sdp.split(/^(?=m=)/m);
  for (const section of sections) {
    const media = /^m=video \S+ \S+ (\d+)/m.exec(section);
    if (!media) continue;
    const payloadType = Number(media[1]);
    const rtpmap = new RegExp(`^a=rtpmap:${payloadType} ([^/\\s]+)`, 'm').exec(section);
    const control = /^a=control:(\S+)/m.exec(section)?.[1] ?? '';
    const sprop = new RegExp(`^a=fmtp:${payloadType} .*?sprop-parameter-sets=([^;\\s]+)`, 'm').exec(
      section,
    );
    return {
      codec: rtpmap?.[1] ?? '',
      payloadType,
      control: resolveControl(base, control),
      parameterSets: sprop ? parseSpropParameterSets(sprop[1]!) : [],
    };
  }
  return undefined;
}

/** Splits the socket bytes into `$`-framed interleaved packets and RTSP replies. */
export function createRtspReader(handlers: {
  onInterleaved: (channel: number, payload: Buffer) => void;
  onResponse: (response: RtspResponse) => void;
}): { push: (chunk: Buffer) => void } {
  let pending: Buffer = Buffer.alloc(0);
  return {
    push(chunk) {
      pending = pending.length === 0 ? chunk : Buffer.concat([pending, chunk]);
      let offset = 0;
      for (;;) {
        if (pending.length - offset < 4) break;
        if (pending[offset] === 0x24) {
          const length = pending.readUInt16BE(offset + 2);
          if (pending.length - offset < 4 + length) break;
          handlers.onInterleaved(
            pending[offset + 1]!,
            Buffer.from(pending.subarray(offset + 4, offset + 4 + length)),
          );
          offset += 4 + length;
          continue;
        }
        const headEnd = pending.indexOf('\r\n\r\n', offset, 'latin1');
        if (headEnd < 0) break;
        const head = pending.toString('latin1', offset, headEnd);
        const bodyLength = Number(/^content-length:\s*(\d+)/im.exec(head)?.[1] ?? 0);
        const end = headEnd + 4 + bodyLength;
        if (pending.length < end) break;
        handlers.onResponse(parseRtspResponse(pending.toString('latin1', offset, end)));
        offset = end;
      }
      if (offset > 0) pending = pending.subarray(offset);
    },
  };
}

export interface RtspStreamOptions {
  url: string;
  credentials: Credentials;
  onAccessUnit: (au: AccessUnit) => void;
  /** Called once, when the session ends for any reason after it was opened. */
  onEnd: (error?: Error) => void;
  requestTimeoutMs?: number;
}

export interface RtspStream {
  video: SdpVideo;
  close: () => void;
}

const DEFAULT_SESSION_TIMEOUT_S = 60;

export function openRtspStream(options: RtspStreamOptions): Promise<RtspStream> {
  const target = new URL(options.url);
  const socket: Socket = connect(Number(target.port) || 554, target.hostname);
  const timeoutMs = options.requestTimeoutMs ?? 10_000;
  const waiting = new Map<
    number,
    { resolve: (r: RtspResponse) => void; reject: (e: Error) => void }
  >();
  let cseq = 0;
  let challenge: DigestChallenge | undefined;
  let session: string | undefined;
  let videoChannel = 0;
  let keepalive: ReturnType<typeof setInterval> | undefined;
  let opened = false;
  let ended = false;

  const depacketizer = {
    current: undefined as ReturnType<typeof createH264Depacketizer> | undefined,
  };

  function end(error?: Error): void {
    if (ended) return;
    ended = true;
    if (keepalive) clearInterval(keepalive);
    for (const { reject } of waiting.values()) reject(error ?? new Error('RTSP session closed'));
    waiting.clear();
    socket.destroy();
    if (opened) options.onEnd(error);
  }

  const reader = createRtspReader({
    onInterleaved(channel, payload) {
      if (channel === videoChannel) depacketizer.current?.push(payload);
    },
    onResponse(response) {
      const id = Number(response.headers.get('cseq'));
      const entry = waiting.get(id);
      if (!entry) return;
      waiting.delete(id);
      entry.resolve(response);
    },
  });

  socket.on('data', (chunk: Buffer) => {
    try {
      reader.push(chunk);
    } catch (err) {
      end(err instanceof Error ? err : new Error(String(err)));
    }
  });
  socket.on('error', (err) => end(err));
  socket.on('close', () => end());

  function requestText(id: number, method: string, uri: string, headers: Record<string, string>) {
    const lines = [`${method} ${uri} RTSP/1.0`, `CSeq: ${id}`, 'User-Agent: vj-gui'];
    if (session) lines.push(`Session: ${session}`);
    if (challenge) {
      lines.push(
        `Authorization: ${digestAuthorization(challenge, options.credentials, method, uri)}`,
      );
    }
    for (const [k, v] of Object.entries(headers)) lines.push(`${k}: ${v}`);
    return `${lines.join('\r\n')}\r\n\r\n`;
  }

  function send(
    method: string,
    uri: string,
    headers: Record<string, string> = {},
  ): Promise<RtspResponse> {
    const id = ++cseq;
    return new Promise<RtspResponse>((resolve, reject) => {
      const timer = setTimeout(() => {
        waiting.delete(id);
        reject(new Error(`RTSP ${method} timed out`));
      }, timeoutMs);
      waiting.set(id, {
        resolve: (r) => {
          clearTimeout(timer);
          resolve(r);
        },
        reject: (e) => {
          clearTimeout(timer);
          reject(e);
        },
      });
      socket.write(requestText(id, method, uri, headers));
    });
  }

  async function request(
    method: string,
    uri: string,
    headers?: Record<string, string>,
  ): Promise<RtspResponse> {
    let response = await send(method, uri, headers);
    if (response.status === 401) {
      challenge = parseDigestChallenge(response.headers.get('www-authenticate'));
      if (!challenge) throw new Error('camera did not offer digest auth over RTSP');
      response = await send(method, uri, headers);
    }
    if (response.status !== 200) {
      throw new Error(`RTSP ${method} failed: ${response.status} ${response.reason}`);
    }
    return response;
  }

  async function open(): Promise<RtspStream> {
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('error', reject);
    });

    const described = await request('DESCRIBE', options.url, { Accept: 'application/sdp' });
    const base =
      described.headers.get('content-base') ??
      described.headers.get('content-location') ??
      options.url;
    const video = parseSdp(described.body, base);
    if (!video) throw new Error('the camera offered no video track');
    if (video.codec.toUpperCase() !== 'H264') {
      throw new Error(
        `the stream is ${video.codec || 'unknown'}, not H264; set the stream's encoding to H.264`,
      );
    }

    const setup = await request('SETUP', video.control, {
      Transport: 'RTP/AVP/TCP;unicast;interleaved=0-1',
    });
    const sessionHeader = setup.headers.get('session') ?? '';
    session = sessionHeader.split(';')[0]!.trim();
    const timeoutS = Number(/timeout=(\d+)/.exec(sessionHeader)?.[1]) || DEFAULT_SESSION_TIMEOUT_S;
    videoChannel = Number(/interleaved=(\d+)/.exec(setup.headers.get('transport') ?? '')?.[1] ?? 0);

    depacketizer.current = createH264Depacketizer(options.onAccessUnit, video.parameterSets);
    await request('PLAY', base, { Range: 'npt=0.000-' });
    opened = true;

    keepalive = setInterval(
      () => {
        request('GET_PARAMETER', base).catch((err: Error) => end(err));
      },
      (timeoutS * 1000) / 2,
    );

    return {
      video,
      close() {
        if (ended) return;
        if (keepalive) clearInterval(keepalive);
        socket.write(requestText(++cseq, 'TEARDOWN', base, {}), () => end());
      },
    };
  }

  return open().catch((err: Error) => {
    end(err);
    throw err;
  });
}
