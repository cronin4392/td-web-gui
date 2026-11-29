import { optionalEnv } from '../platform/env';
import {
  digestAuthorization,
  parseDigestChallenge,
  type Credentials,
  type DigestChallenge,
} from './digest';

export interface CameraConfig extends Credentials {
  host: string;
}

export function cameraConfigFromEnv(
  env: Record<string, string | undefined>,
): CameraConfig | undefined {
  const host = optionalEnv(env, 'VJ_CAMERA_HOST');
  if (!host) return undefined;
  return {
    host,
    username: optionalEnv(env, 'VJ_CAMERA_USER'),
    password: optionalEnv(env, 'VJ_CAMERA_PASSWORD'),
  };
}

export class CameraError extends Error {
  constructor(
    message: string,
    readonly status = 502,
  ) {
    super(message);
  }
}

export interface CgiClient {
  /** `path` is the whole request target, `/cgi-bin/<file>.cgi?...`. */
  get(path: string): Promise<string>;
}

export function createCgiClient(config: CameraConfig, fetchImpl: typeof fetch = fetch): CgiClient {
  let challenge: DigestChallenge | undefined;

  function request(path: string): Promise<Response> {
    const headers: Record<string, string> = {};
    if (challenge) headers.Authorization = digestAuthorization(challenge, config, 'GET', path);
    return fetchImpl(`http://${config.host}${path}`, { headers });
  }

  return {
    async get(path) {
      let res = await request(path);
      if (res.status === 401) {
        challenge = parseDigestChallenge(res.headers.get('www-authenticate') ?? undefined);
        if (!challenge) throw new CameraError('camera did not offer digest auth');
        res = await request(path);
        if (res.status === 401) throw new CameraError('camera rejected the login');
      }
      const text = await res.text();
      if (!res.ok) throw new CameraError(`camera replied ${res.status}: ${text.trim()}`);
      return text;
    },
  };
}

/** `getConfig` answers `table.<key>=<value>` lines; the map is keyed without the prefix. */
export function parseConfigLines(text: string): Map<string, string> {
  const map = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    map.set(line.slice(0, eq).replace(/^table\./, ''), line.slice(eq + 1));
  }
  return map;
}

export function assertAccepted(reply: string, what: string): void {
  if (reply.trim() !== 'OK') throw new CameraError(`camera refused ${what}: ${reply.trim()}`);
}
