import {
  isCameraSettings,
  type CameraSettings,
  type CameraSettingsPatch,
  type PtzRequest,
} from '@domain/camera/camera';

const ROUTE = '/api/camera';

async function expectOk(res: Response): Promise<Response> {
  if (!res.ok) throw new Error((await res.text()) || `${res.status} ${res.statusText}`);
  return res;
}

async function settingsFrom(res: Response): Promise<CameraSettings> {
  const body: unknown = await (await expectOk(res)).json();
  if (!isCameraSettings(body)) throw new Error('camera settings failed shape validation');
  return body;
}

function post(path: string, body: unknown): Promise<Response> {
  return fetch(`${ROUTE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export interface CameraApi {
  fetchSettings: () => Promise<CameraSettings>;
  saveSettings: (patch: CameraSettingsPatch) => Promise<CameraSettings>;
  ptz: (request: PtzRequest) => Promise<void>;
}

export const cameraApi: CameraApi = {
  fetchSettings: () => fetch(`${ROUTE}/settings`).then(settingsFrom),
  saveSettings: (patch) => post('/settings', patch).then(settingsFrom),
  ptz: async (request) => {
    await expectOk(await post('/ptz', request));
  },
};

export function cameraStreamUrl(subtype: string): string {
  return `${ROUTE}/stream?subtype=${subtype}`;
}
