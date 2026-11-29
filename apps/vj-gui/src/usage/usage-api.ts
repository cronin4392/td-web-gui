import { fetchJsonOr } from '@/platform/fetch-json';
import {
  isLayerScores,
  isLiveStatus,
  isUsageScores,
  type LayerScores,
  type LiveStatus,
  type UsageKind,
  type UsageReport,
  type UsageScores,
} from '@domain/usage/usage';

const ENDPOINT = '/api/usage';

async function liveStatusFrom(res: Response, verb: string): Promise<LiveStatus> {
  if (!res.ok) throw new Error((await res.text()) || `${verb} failed (${res.status})`);
  const body: unknown = await res.json();
  if (!isLiveStatus(body)) throw new Error(`${verb} response failed shape validation`);
  return body;
}

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${ENDPOINT}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Falls back to off: a server that cannot say is not tracking. */
export async function fetchLive(): Promise<LiveStatus> {
  return fetchJsonOr(
    `${ENDPOINT}/live`,
    isLiveStatus,
    () => ({ on: false, paused: false }),
    'failed to read Live mode',
  );
}

export async function setLive(on: boolean): Promise<LiveStatus> {
  return liveStatusFrom(await post('live', { on }), 'live');
}

export async function postReport(report: UsageReport): Promise<LiveStatus> {
  return liveStatusFrom(await post('report', report), 'report');
}

/** Falls back to no scores, which sorts as the order the picker already had. */
export async function fetchScores(kind: UsageKind): Promise<UsageScores> {
  return fetchJsonOr(
    `${ENDPOINT}/scores?kind=${kind}`,
    isUsageScores,
    () => ({}),
    `failed to load ${kind} usage scores`,
  );
}

export async function fetchLayerScores(): Promise<LayerScores> {
  return fetchJsonOr(
    `${ENDPOINT}/layers`,
    isLayerScores,
    () => ({}),
    'failed to load usage by layer',
  );
}
