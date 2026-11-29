import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CameraSettings, CameraSettingsPatch } from '@domain/camera/camera';
import { createCameraSettingsStore } from './settings';

const BASE: CameraSettings = {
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
};

function fakeApi(opts: { fail?: boolean } = {}) {
  const saved: CameraSettingsPatch[] = [];
  let remote = BASE;
  return {
    saved,
    api: {
      fetchSettings: async () => remote,
      saveSettings: async (patch: CameraSettingsPatch) => {
        if (opts.fail) throw new Error('camera refused the settings change: Error');
        saved.push(patch);
        remote = {
          profile: patch.profile ?? remote.profile,
          picture: { ...remote.picture, ...patch.picture },
          ir: { ...remote.ir, ...patch.ir },
        };
        return remote;
      },
    },
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createCameraSettingsStore', () => {
  it('loads, then applies updates at once and saves them merged after a pause', async () => {
    const { api, saved } = fakeApi();
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ picture: { brightness: 10 } });
    store.update({ picture: { brightness: 20, contrast: 30 } });
    store.update({ ir: { mode: 'Manual' } });
    expect(store.settings()!.picture).toMatchObject({ brightness: 20, contrast: 30 });
    expect(saved).toEqual([]);
    await vi.advanceTimersByTimeAsync(200);
    expect(saved).toEqual([{ picture: { brightness: 20, contrast: 30 }, ir: { mode: 'Manual' } }]);
    store.dispose();
  });

  it('keeps edits made while a save is in flight', async () => {
    const { api, saved } = fakeApi();
    let release: (() => void) | undefined;
    const prompt = api.saveSettings;
    api.saveSettings = (patch) =>
      release
        ? prompt(patch)
        : new Promise((resolve) => {
            release = () => resolve(prompt(patch));
          });
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ picture: { gamma: 1 } });
    await vi.advanceTimersByTimeAsync(200);
    store.update({ picture: { gamma: 2 } });
    release!();
    await vi.advanceTimersByTimeAsync(0);
    expect(store.settings()!.picture.gamma).toBe(2);
    await vi.advanceTimersByTimeAsync(200);
    expect(saved.map((p) => p.picture?.gamma)).toEqual([1, 2]);
    store.dispose();
  });

  it('switching profile shows the camera values that came back', async () => {
    const { api } = fakeApi();
    api.saveSettings = async () => ({
      ...BASE,
      profile: 'night',
      ir: { mode: 'Off', intensity: 0 },
    });
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ profile: 'night' });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.settings()!.ir).toEqual({ mode: 'Off', intensity: 0 });
    store.dispose();
  });

  it('sends an edit still waiting out the pause when disposed, and ignores later ones', async () => {
    const { api, saved } = fakeApi();
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ picture: { brightness: 80 } });
    store.dispose();
    await vi.advanceTimersByTimeAsync(0);
    expect(saved).toEqual([{ picture: { brightness: 80 } }]);
    store.update({ profile: 'night' });
    await vi.advanceTimersByTimeAsync(200);
    expect(saved).toHaveLength(1);
  });

  it('sends an edit made during an in-flight save once that save lands, even after dispose', async () => {
    const { api, saved } = fakeApi();
    let release: (() => void) | undefined;
    const prompt = api.saveSettings;
    api.saveSettings = (patch) =>
      release
        ? prompt(patch)
        : new Promise((resolve) => {
            release = () => resolve(prompt(patch));
          });
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ picture: { gamma: 1 } });
    await vi.advanceTimersByTimeAsync(200);
    store.update({ picture: { gamma: 2 } });
    store.dispose();
    release!();
    await vi.advanceTimersByTimeAsync(0);
    expect(saved.map((p) => p.picture?.gamma)).toEqual([1, 2]);
  });

  it('shows the camera values again after a failed save', async () => {
    const { api } = fakeApi({ fail: true });
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ picture: { contrast: 70 } });
    expect(store.settings()!.picture.contrast).toBe(70);
    await vi.advanceTimersByTimeAsync(200);
    expect(store.error()).toMatch(/refused/);
    expect(store.settings()!.picture.contrast).toBe(50);
    store.dispose();
  });

  it('surfaces a failed save and a failed load', async () => {
    const { api } = fakeApi({ fail: true });
    const store = createCameraSettingsStore(api);
    await store.load();
    store.update({ ir: { intensity: 9 } });
    await vi.advanceTimersByTimeAsync(200);
    expect(store.error()).toMatch(/refused/);

    const broken = createCameraSettingsStore({
      ...api,
      fetchSettings: async () => {
        throw new Error('camera not configured');
      },
    });
    await broken.load();
    expect(broken.error()).toBe('camera not configured');
    expect(broken.settings()).toBeUndefined();
  });
});
