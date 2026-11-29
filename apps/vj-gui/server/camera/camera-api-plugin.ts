import type { ServerResponse } from 'node:http';
import type { Connect, Plugin, PreviewServer, ViteDevServer } from 'vite';
import {
  isCameraSettingsPatch,
  isPtzRequest,
  STREAM_SUBTYPES,
  type StreamSubtype,
} from '../../domain/camera/camera';
import { encodeConfigRecord, encodeRecord } from '../../domain/camera/stream';
import { readValidBody, routePath, sendError, sendJson } from '../platform/api-plugin';
import {
  assertAccepted,
  cameraConfigFromEnv,
  CameraError,
  createCgiClient,
  type CameraConfig,
} from './cgi';
import { avcCodecString, type AccessUnit } from './h264';
import { openRtspStream, type RtspStreamOptions } from './rtsp';
import { readCameraSettings, writeCameraSettings } from './settings';

const ROUTE = '/api/camera';
const PTZ_SPEED = 1;
const RTSP_PORT = 554;

export interface CameraApiDeps {
  config: CameraConfig | undefined;
  fetchImpl?: typeof fetch;
  openStream?: (options: RtspStreamOptions) => ReturnType<typeof openRtspStream>;
}

function failWith(res: ServerResponse, err: unknown): void {
  sendError(res, err instanceof CameraError ? err.status : 500, err);
}

function isSubtype(x: string | null): x is StreamSubtype {
  return x !== null && x in STREAM_SUBTYPES;
}

/** Relays access units as stream records. Nothing goes out before the first
 * keyframe, which also names the codec; a browser that can't keep up loses
 * frames up to the next keyframe rather than falling ever further behind. */
function createRelay(res: ServerResponse): (au: AccessUnit) => void {
  let configSent = false;
  let awaitingKey = true;
  return (au) => {
    if (au.keyframe) {
      if (!configSent && au.sps) {
        res.write(encodeConfigRecord({ codec: avcCodecString(au.sps) }));
        configSent = true;
      }
      awaitingKey = false;
    }
    if (!configSent || awaitingKey) return;
    if (res.writableNeedDrain) {
      awaitingKey = true;
      return;
    }
    res.write(
      encodeRecord({
        kind: au.keyframe ? 'key' : 'delta',
        timestamp: au.timestamp,
        payload: au.data,
      }),
    );
  };
}

export function cameraApiHandler(deps: CameraApiDeps): Connect.NextHandleFunction {
  const openStream = deps.openStream ?? openRtspStream;
  const cgi = deps.config ? createCgiClient(deps.config, deps.fetchImpl) : undefined;

  async function streamTo(res: ServerResponse, config: CameraConfig, subtype: StreamSubtype) {
    const queued: AccessUnit[] = [];
    let relay: ((au: AccessUnit) => void) | undefined;
    let stream: Awaited<ReturnType<typeof openStream>> | undefined;
    let gone = false;
    res.on('close', () => {
      gone = true;
      stream?.close();
    });
    try {
      stream = await openStream({
        url: `rtsp://${config.host}:${RTSP_PORT}/cam/realmonitor?channel=1&subtype=${STREAM_SUBTYPES[subtype]}`,
        credentials: config,
        onAccessUnit: (au) => (relay ? relay(au) : queued.push(au)),
        onEnd: () => res.end(),
      });
    } catch (err) {
      if (!gone) sendError(res, 502, err);
      return;
    }
    if (gone) {
      stream.close();
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    res.flushHeaders();
    relay = createRelay(res);
    for (const au of queued) relay(au);
  }

  return async (req, res, next) => {
    const path = routePath(req);
    if (!deps.config || !cgi) {
      sendError(
        res,
        503,
        'camera not configured: set VJ_CAMERA_HOST, VJ_CAMERA_USER and VJ_CAMERA_PASSWORD in .env',
      );
      return;
    }

    if (path === '/settings' && req.method === 'GET') {
      try {
        sendJson(res, await readCameraSettings(cgi));
      } catch (err) {
        failWith(res, err);
      }
      return;
    }

    if (path === '/settings' && req.method === 'POST') {
      const body = await readValidBody(
        req,
        res,
        isCameraSettingsPatch,
        '{ profile?, picture?, ir? }',
      );
      if (body === undefined) return;
      try {
        sendJson(res, await writeCameraSettings(cgi, body));
      } catch (err) {
        failWith(res, err);
      }
      return;
    }

    if (path === '/ptz' && req.method === 'POST') {
      const body = await readValidBody(req, res, isPtzRequest, '{ direction, action }');
      if (body === undefined) return;
      try {
        const query = `action=${body.action}&channel=0&code=${body.direction}&arg1=0&arg2=${PTZ_SPEED}&arg3=0`;
        assertAccepted(
          await cgi.get(`/cgi-bin/ptz.cgi?${query}`),
          `${body.action} ${body.direction}`,
        );
        sendJson(res, { ok: true });
      } catch (err) {
        failWith(res, err);
      }
      return;
    }

    if (path === '/stream' && req.method === 'GET') {
      const subtype = new URL(req.url ?? '', 'http://localhost').searchParams.get('subtype');
      if (!isSubtype(subtype)) {
        sendError(res, 400, 'expected ?subtype=main|sub');
        return;
      }
      await streamTo(res, deps.config, subtype);
      return;
    }

    next();
  };
}

export function vjGuiCameraApiPlugin(): Plugin {
  const attach = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use(ROUTE, cameraApiHandler({ config: cameraConfigFromEnv(process.env) }));
  };
  return { name: 'vj-gui-camera-api', configureServer: attach, configurePreviewServer: attach };
}
