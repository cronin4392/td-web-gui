import { createSignal } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach, describe, expect, it } from 'vitest';
import type { PtzRequest } from '@domain/camera/camera';
import type { CameraApi } from './camera-api';
import { CameraStage } from './CameraStage';
import type { CameraStream, StreamStatus } from './stream';

function fakeApi() {
  const ptz: PtzRequest[] = [];
  const unused = () => Promise.reject(new Error('the stage never touches settings'));
  const api: CameraApi = {
    fetchSettings: unused,
    saveSettings: unused,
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
  const createStream = (options: { subtype: string; canvas: HTMLCanvasElement }): CameraStream => {
    created.push(options);
    return { status, error, close: () => undefined };
  };
  return { createStream, created, setStatus, setError };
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
    () => <CameraStage api={api} subtype="main" createStream={createStream} />,
    host,
  );
  return host;
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('CameraStage', () => {
  it('opens the given stream on the canvas and shows its status or error unless it is playing', () => {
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

  it('shows a failed PTZ request over the picture until one succeeds', async () => {
    const { api } = fakeApi();
    let fail = true;
    api.ptz = () => (fail ? Promise.reject(new Error('camera busy')) : Promise.resolve());
    const stream = fakeStream();
    const el = mount(api, stream.createStream);
    stream.setStatus('playing');
    const up = el.querySelector<HTMLButtonElement>('button[aria-label="Tilt up"]')!;
    up.setPointerCapture = () => undefined;
    up.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    await tick();
    expect(el.textContent).toContain('camera busy');
    fail = false;
    up.dispatchEvent(new Event('pointerup', { bubbles: true }));
    await tick();
    expect(el.textContent).not.toContain('camera busy');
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
});
