import { describe, expect, it, vi } from 'vitest';
import type { CameraSettings } from '@domain/camera/camera';
import type { CameraApi } from './camera-api';
import { fakeStream, mount, tick } from './camera.test-helpers';
import { CameraPanel } from './CameraDialog';

const SETTINGS: CameraSettings = {
  profile: 'night',
  picture: { brightness: 61, contrast: 50, saturation: 50, sharpness: 50, gamma: 50, mirror: true },
  ir: { mode: 'Manual', intensity: 70 },
};

function fakeApi() {
  const api: CameraApi = {
    fetchSettings: async () => SETTINGS,
    saveSettings: async (patch) =>
      ({
        ...SETTINGS,
        ...patch,
        picture: { ...SETTINGS.picture, ...patch.picture },
      }) as CameraSettings,
    ptz: async () => undefined,
  };
  return { api };
}

function mountPanel(api: CameraApi, createStream: ReturnType<typeof fakeStream>['createStream']) {
  return mount(() => (
    <CameraPanel api={api} onClose={() => undefined} createStream={createStream} />
  ));
}

describe('CameraPanel', () => {
  it('switching stream closes the old one and opens the other', () => {
    const { api } = fakeApi();
    const stream = fakeStream();
    const el = mountPanel(api, stream.createStream);
    el.querySelector<HTMLButtonElement>('button[aria-label="Sub stream"]')!.click();
    expect(stream.closed()).toBe(1);
    expect(stream.created.map((c) => c.subtype)).toEqual(['main', 'sub']);
    el.querySelector<HTMLButtonElement>('button[aria-label="Sub stream"]')!.click();
    expect(stream.created.map((c) => c.subtype)).toEqual(['main', 'sub', 'sub']);
  });

  it('switches the camera to the Night profile on open, and only then', async () => {
    const { api } = fakeApi();
    const save = vi.spyOn(api, 'saveSettings');
    mountPanel(api, fakeStream().createStream);
    await tick();
    expect(save).not.toHaveBeenCalled();

    const general = fakeApi();
    general.api.fetchSettings = async () => ({ ...SETTINGS, profile: 'general' });
    const saveGeneral = vi.spyOn(general.api, 'saveSettings');
    vi.useFakeTimers();
    try {
      mountPanel(general.api, fakeStream().createStream);
      await vi.advanceTimersByTimeAsync(200);
      expect(saveGeneral).toHaveBeenCalledWith({ profile: 'night' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders the loaded settings and sends an edit', async () => {
    vi.useFakeTimers();
    try {
      const { api } = fakeApi();
      const save = vi.spyOn(api, 'saveSettings');
      const el = mountPanel(api, fakeStream().createStream);
      await vi.advanceTimersByTimeAsync(0);
      const selected = el.querySelector<HTMLOptionElement>('option:checked')!;
      expect(selected.value).toBe('night');
      expect(
        el
          .querySelector<HTMLButtonElement>('button[aria-label="Mirror"]')!
          .getAttribute('aria-pressed'),
      ).toBe('true');
      expect(
        el.querySelector<HTMLInputElement>('input[type="radio"]:checked')!.closest('label')!
          .textContent,
      ).toBe('Manual');

      const brightness = el.querySelector<HTMLInputElement>('input[type="range"]')!;
      brightness.value = '20';
      brightness.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(200);
      expect(save).toHaveBeenCalledWith({ picture: { brightness: 20 } });
    } finally {
      vi.useRealTimers();
    }
    await tick();
  });
});
