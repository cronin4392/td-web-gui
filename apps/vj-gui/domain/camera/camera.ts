export const PROFILES = ['day', 'night', 'general'] as const;
export type Profile = (typeof PROFILES)[number];

/** `schedule` and `daynight` can be read but not chosen over CGI. */
export type ProfileMode = Profile | 'schedule' | 'daynight';

export const PROFILE_MODE_LABELS: Record<ProfileMode, string> = {
  general: 'General',
  day: 'Day',
  night: 'Night',
  schedule: 'Schedule',
  daynight: 'Day/Night',
};

export const PICTURE_LEVELS = [
  'brightness',
  'contrast',
  'saturation',
  'sharpness',
  'gamma',
] as const;
export type PictureLevel = (typeof PICTURE_LEVELS)[number];

export type PictureSettings = Record<PictureLevel, number> & { mirror: boolean };

export const IR_MODES = ['Auto', 'Manual', 'Off'] as const;
export type IrMode = (typeof IR_MODES)[number];

export interface IrSettings {
  mode: IrMode;
  intensity: number;
}

export interface CameraSettings {
  profile: ProfileMode;
  picture: PictureSettings;
  ir: IrSettings;
}

export interface CameraSettingsPatch {
  profile?: Profile;
  picture?: Partial<PictureSettings>;
  ir?: Partial<IrSettings>;
}

export const PTZ_DIRECTIONS = ['Up', 'Down', 'Left', 'Right'] as const;
export type PtzDirection = (typeof PTZ_DIRECTIONS)[number];

export interface PtzRequest {
  direction: PtzDirection;
  action: 'start' | 'stop';
}

export const STREAM_SUBTYPES = { main: 0, sub: 1 } as const;
export type StreamSubtype = keyof typeof STREAM_SUBTYPES;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null;
}

function isLevel(x: unknown): x is number {
  return typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 100;
}

function isProfile(x: unknown): x is Profile {
  return (PROFILES as readonly unknown[]).includes(x);
}

function isProfileMode(x: unknown): x is ProfileMode {
  return isProfile(x) || x === 'schedule' || x === 'daynight';
}

function isIrMode(x: unknown): x is IrMode {
  return (IR_MODES as readonly unknown[]).includes(x);
}

function isPicturePatch(x: unknown, complete: boolean): x is Partial<PictureSettings> {
  if (!isRecord(x)) return false;
  for (const key of PICTURE_LEVELS) {
    if (key in x ? !isLevel(x[key]) : complete) return false;
  }
  if ('mirror' in x ? typeof x.mirror !== 'boolean' : complete) return false;
  return true;
}

function isIrPatch(x: unknown, complete: boolean): x is Partial<IrSettings> {
  if (!isRecord(x)) return false;
  if ('mode' in x ? !isIrMode(x.mode) : complete) return false;
  if ('intensity' in x ? !isLevel(x.intensity) : complete) return false;
  return true;
}

export function isCameraSettings(x: unknown): x is CameraSettings {
  return (
    isRecord(x) &&
    isProfileMode(x.profile) &&
    isPicturePatch(x.picture, true) &&
    isIrPatch(x.ir, true)
  );
}

export function isCameraSettingsPatch(x: unknown): x is CameraSettingsPatch {
  if (!isRecord(x)) return false;
  if ('profile' in x && !isProfile(x.profile)) return false;
  if ('picture' in x && !isPicturePatch(x.picture, false)) return false;
  if ('ir' in x && !isIrPatch(x.ir, false)) return false;
  return true;
}

export function isPtzRequest(x: unknown): x is PtzRequest {
  return (
    isRecord(x) &&
    (PTZ_DIRECTIONS as readonly unknown[]).includes(x.direction) &&
    (x.action === 'start' || x.action === 'stop')
  );
}
