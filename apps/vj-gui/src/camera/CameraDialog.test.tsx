import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CameraSettings, PtzRequest } from '@domain/camera/camera';
import type { CameraApi } from './camera-api';
import { CameraPanel } from './CameraDialog';
import type { CameraStream, StreamStatus } from './stream';

const SETTINGS: CameraSettings = {
  profile: 'night',
  picture: { brightness: 61, contrast: 50, saturation: 50, sharpness: 50, gamma: 50, mirror: true },
  ir: { mode: 'Manual', intensity: 70 },
};

function fakeApi() {
  const ptz: PtzRequest[] = [];
  const api: CameraApi = {
    fetchSettings: async () => SETTINGS,
    saveSettings: async (patch) =>
      ({
        ...SETTINGS,
        ...patch,
        picture: { ...SETTINGS.picture, ...patch.picture },
      }) as CameraSettings,
    ptz: async (request) => {
      ptz.push(request);
    },
  };
  return { api, ptz };
}

function fakeStream() {
  const [status, setStatus] = createSignal<StreamStatus>('connecting');
  const [error, setError] = createSignal<string>();
  const created: { subtype: string; canvas: HTMLCanvasElement }[] = [];
  let closed = 0;
  const createStream = (options: { subtype: string; canvas: HTMLCanvasElement }): CameraStream => {
    created.push(options);
    return { status, error, close: () => closed++ };
  };
  return { createStream, created, closed: () => closed, setStatus, setError };
}

let host: HTMLDivElement | undefined;
let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  host?.remove();
  host = dispose = undefined;
});

function mount(api: CameraApi, createStream: ReturnType<typeof fakeStream>['createStream']) {
  host = document.createElement('div');
  document.body.appendChild(host);
  dispose = render(
    () => <CameraPanel api={api} onClose={() => undefined} createStream={createStream} />,
    host,
  );
  return host;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('CameraPanel', () => {
  it('opens the main stream on the canvas and shows its status until it plays', async () => {
    const { api } = fakeApi();
    const stream = fakeStream();
    const el = mount(api, stream.createStream);
    expect(stream.created[0]!.subtype).toBe('main');
    expect(stream.created[0]!.canvas).toBe(el.querySelector('canvas'));
    expect(el.textContent).toContain('connecting…');
    stream.setStatus('playing');
    expect(el.textContent).not.toContain('connecting…');
    stream.setError('camera not configured');
    stream.setStatus('error');
    expect(el.textContent).toContain('camera not configured');
  });

  it('switching stream closes the old one and opens the other', () => {
    const { api } = fakeApi();
    const stream = fakeStream();
    const el = mount(api, stream.createStream);
    el.querySelector<HTMLButtonElement>('button[aria-label="Sub stream"]')!.click();
    expect(stream.closed()).toBe(1);
    expect(stream.created.map((c) => c.subtype)).toEqual(['main', 'sub']);
    el.querySelector<HTMLButtonElement>('button[aria-label="Sub stream"]')!.click();
    expect(stream.created.map((c) => c.subtype)).toEqual(['main', 'sub', 'sub']);
  });

  it('switches the camera to the Night profile on open, and only then', async () => {
    const { api } = fakeApi();
    const save = vi.spyOn(api, 'saveSettings');
    mount(api, fakeStream().createStream);
    await tick();
    expect(save).not.toHaveBeenCalled();

    const general = fakeApi();
    general.api.fetchSettings = async () => ({ ...SETTINGS, profile: 'general' });
    const saveGeneral = vi.spyOn(general.api, 'saveSettings');
    vi.useFakeTimers();
    try {
      mount(general.api, fakeStream().createStream);
      await vi.advanceTimersByTimeAsync(200);
      expect(saveGeneral).toHaveBeenCalledWith({ profile: 'night' });
    } finally {
      vi.useRealTimers();
    }
  });

  it('holds an arrow from pointer down to pointer up', async () => {
    const { api, ptz } = fakeApi();
    const el = mount(api, fakeStream().createStream);
    const up = el.querySelector<HTMLButtonElement>('button[aria-label="Tilt up"]')!;
    up.setPointerCapture = () => undefined;
    up.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await tick();
    expect(ptz).toEqual([{ direction: 'Up', action: 'start' }]);
    up.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await tick();
    expect(ptz.at(-1)).toEqual({ direction: 'Up', action: 'stop' });
  });

  it('sends each PTZ request only after the one before it has finished', async () => {
    const { api, ptz } = fakeApi();
    const answers: (() => void)[] = [];
    api.ptz = (request) => {
      ptz.push(request);
      return new Promise<void>((resolve) => answers.push(resolve));
    };
    const el = mount(api, fakeStream().createStream);
    const left = el.querySelector<HTMLButtonElement>('button[aria-label="Pan left"]')!;
    left.setPointerCapture = () => undefined;
    left.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    left.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await tick();
    expect(ptz).toEqual([{ direction: 'Left', action: 'start' }]);
    answers[0]!();
    await tick();
    expect(ptz).toEqual([
      { direction: 'Left', action: 'start' },
      { direction: 'Left', action: 'stop' },
    ]);
  });

  it('keeps holding an arrow button pressed after the view had focus', async () => {
    const { api, ptz } = fakeApi();
    const el = mount(api, fakeStream().createStream);
    const stage = el.querySelector<HTMLElement>('[aria-label^="Camera view"]')!;
    const right = el.querySelector<HTMLButtonElement>('button[aria-label="Pan right"]')!;
    right.setPointerCapture = () => undefined;
    stage.focus();
    right.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    right.focus();
    await tick();
    expect(ptz).toEqual([{ direction: 'Right', action: 'start' }]);
    right.blur();
    await tick();
    expect(ptz.at(-1)).toEqual({ direction: 'Right', action: 'stop' });
  });

  it('drives the camera from the arrow keys while the view is focused', async () => {
    const { api, ptz } = fakeApi();
    const el = mount(api, fakeStream().createStream);
    const stage = el.querySelector<HTMLElement>('[aria-label^="Camera view"]')!;
    stage.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    stage.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', repeat: true, bubbles: true }),
    );
    stage.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowLeft', bubbles: true }));
    await tick();
    expect(ptz).toEqual([
      { direction: 'Left', action: 'start' },
      { direction: 'Left', action: 'stop' },
    ]);
  });

  it('renders the loaded settings and sends an edit', async () => {
    vi.useFakeTimers();
    try {
      const { api } = fakeApi();
      const save = vi.spyOn(api, 'saveSettings');
      const el = mount(api, fakeStream().createStream);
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
