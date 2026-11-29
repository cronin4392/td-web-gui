import {
  PICTURE_LEVELS,
  type CameraSettings,
  type CameraSettingsPatch,
  type IrMode,
  type Profile,
  type ProfileMode,
} from '../../domain/camera/camera';
import { assertAccepted, CameraError, parseConfigLines, type CgiClient } from './cgi';

const PROFILE_INDEX: Record<Profile, number> = { day: 0, night: 1, general: 2 };
const PROFILE_BY_INDEX: Profile[] = ['day', 'night', 'general'];

const TABLES = [
  'VideoInMode',
  'VideoColor',
  'VideoInSharpness',
  'VideoImageControl',
  'Lighting_V2',
];

const LEVEL_KEYS = {
  brightness: (p: number) => `VideoColor[0][${p}].Brightness`,
  contrast: (p: number) => `VideoColor[0][${p}].Contrast`,
  saturation: (p: number) => `VideoColor[0][${p}].Saturation`,
  sharpness: (p: number) => `VideoInSharpness[0][${p}].Sharpness`,
  gamma: (p: number) => `VideoColor[0][${p}].Gamma`,
} as const;

const MIRROR_KEY = 'VideoImageControl[0].Mirror';
const IR_MODE_KEY = (p: number) => `Lighting_V2[0][${p}][0].Mode`;
const IR_LEVEL_KEY = (p: number) => `Lighting_V2[0][${p}][0].MiddleLight[0].Light`;

export function profileMode(config: Map<string, string>): ProfileMode {
  const mode = config.get('VideoInMode[0].Mode');
  if (mode === '1') return 'schedule';
  if (mode === '2') return 'daynight';
  return PROFILE_BY_INDEX[activeProfileIndex(config)]!;
}

/** Under Schedule and Day/Night the running profile depends on the clock or the
 * light sensor, which CGI doesn't report, so the Day slot is edited then. */
export function activeProfileIndex(config: Map<string, string>): number {
  const index = Number(config.get('VideoInMode[0].Config[0]'));
  return index >= 0 && index <= 2 ? index : 0;
}

function need(config: Map<string, string>, key: string): string {
  const value = config.get(key);
  if (value === undefined) throw new CameraError(`camera config has no ${key}`);
  return value;
}

function level(config: Map<string, string>, key: string): number {
  const value = Number(need(config, key));
  if (!Number.isInteger(value)) throw new CameraError(`camera config ${key} is not a number`);
  return Math.min(100, Math.max(0, value));
}

function irMode(value: string): IrMode {
  return value === 'Manual' || value === 'Off' ? value : 'Auto';
}

export function settingsFromConfig(config: Map<string, string>): CameraSettings {
  const p = activeProfileIndex(config);
  return {
    profile: profileMode(config),
    picture: {
      brightness: level(config, LEVEL_KEYS.brightness(p)),
      contrast: level(config, LEVEL_KEYS.contrast(p)),
      saturation: level(config, LEVEL_KEYS.saturation(p)),
      sharpness: level(config, LEVEL_KEYS.sharpness(p)),
      gamma: level(config, LEVEL_KEYS.gamma(p)),
      mirror: need(config, MIRROR_KEY) === 'true',
    },
    ir: {
      mode: irMode(need(config, IR_MODE_KEY(p))),
      intensity: level(config, IR_LEVEL_KEY(p)),
    },
  };
}

/** The `setConfig` fields for a patch, aimed at profile `p` — the one the patch
 * itself selects when it names a profile, otherwise the running one. */
export function patchFields(patch: CameraSettingsPatch, running: number): Record<string, string> {
  const fields: Record<string, string> = {};
  let p = running;
  if (patch.profile) {
    p = PROFILE_INDEX[patch.profile];
    fields['VideoInMode[0].Mode'] = '0';
    fields['VideoInMode[0].Config[0]'] = String(p);
  }
  for (const key of PICTURE_LEVELS) {
    const value = patch.picture?.[key];
    if (value !== undefined) fields[LEVEL_KEYS[key](p)] = String(value);
  }
  if (patch.picture?.mirror !== undefined) fields[MIRROR_KEY] = String(patch.picture.mirror);
  if (patch.ir?.mode !== undefined) fields[IR_MODE_KEY(p)] = patch.ir.mode;
  if (patch.ir?.intensity !== undefined) fields[IR_LEVEL_KEY(p)] = String(patch.ir.intensity);
  return fields;
}

async function readConfig(cgi: CgiClient, tables: string[]): Promise<Map<string, string>> {
  const merged = new Map<string, string>();
  const replies = await Promise.all(
    tables.map((name) => cgi.get(`/cgi-bin/configManager.cgi?action=getConfig&name=${name}`)),
  );
  for (const reply of replies) {
    for (const [key, value] of parseConfigLines(reply)) merged.set(key, value);
  }
  return merged;
}

export async function readCameraSettings(cgi: CgiClient): Promise<CameraSettings> {
  return settingsFromConfig(await readConfig(cgi, TABLES));
}

export async function writeCameraSettings(
  cgi: CgiClient,
  patch: CameraSettingsPatch,
): Promise<CameraSettings> {
  const running = patch.profile ? 0 : activeProfileIndex(await readConfig(cgi, ['VideoInMode']));
  const fields = Object.entries(patchFields(patch, running));
  if (fields.length > 0) {
    const query = fields.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    assertAccepted(
      await cgi.get(`/cgi-bin/configManager.cgi?action=setConfig&${query}`),
      'the settings change',
    );
  }
  return readCameraSettings(cgi);
}
