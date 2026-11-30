import { createSignal, type JSX } from 'solid-js';
import { render } from 'solid-js/web';
import { afterEach } from 'vitest';
import type { CameraStream, StreamStatus } from './stream';

export function fakeStream() {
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

export function mount(ui: () => JSX.Element): HTMLDivElement {
  host = document.createElement('div');
  document.body.appendChild(host);
  dispose = render(ui, host);
  return host;
}

export function unmount(): void {
  dispose?.();
  host?.remove();
  host = dispose = undefined;
}

afterEach(unmount);

export const tick = () => new Promise((r) => setTimeout(r, 0));
