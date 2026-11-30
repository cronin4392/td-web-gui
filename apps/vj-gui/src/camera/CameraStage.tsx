import { createEffect, createSignal, For, onCleanup, Show, type JSX } from 'solid-js';
import type { PtzDirection, StreamSubtype } from '@domain/camera/camera';
import type { CameraApi } from './camera-api';
import { createPtzHold } from './ptz-hold';
import { createCameraStream, type CameraStream } from './stream';
import styles from './CameraStage.module.css';

const ARROWS: { direction: PtzDirection; label: string; glyph: string; key: string }[] = [
  { direction: 'Up', label: 'Tilt up', glyph: '▲', key: 'ArrowUp' },
  { direction: 'Down', label: 'Tilt down', glyph: '▼', key: 'ArrowDown' },
  { direction: 'Left', label: 'Pan left', glyph: '◀', key: 'ArrowLeft' },
  { direction: 'Right', label: 'Pan right', glyph: '▶', key: 'ArrowRight' },
];

function arrowFor(key: string) {
  return ARROWS.find((a) => a.key === key);
}

export function CameraStage(props: {
  api: CameraApi;
  subtype: StreamSubtype;
  createStream?: typeof createCameraStream;
  class?: string;
}): JSX.Element {
  const [ptzError, setPtzError] = createSignal<string>();
  // One at a time: a `stop` that overtakes its `start` leaves the camera moving.
  let ptzQueue = Promise.resolve();
  const hold = createPtzHold((request) => {
    ptzQueue = ptzQueue
      .then(() => props.api.ptz(request))
      .then(
        () => {
          setPtzError(undefined);
        },
        (err: unknown) => {
          setPtzError(err instanceof Error ? err.message : String(err));
        },
      );
  });
  onCleanup(() => hold.releaseAll());

  const [stream, setStream] = createSignal<CameraStream>();
  let canvas!: HTMLCanvasElement;
  createEffect(() => {
    const next = (props.createStream ?? createCameraStream)({ subtype: props.subtype, canvas });
    setStream(next);
    onCleanup(() => next.close());
  });

  const status = () => {
    const s = stream();
    if (!s || s.status() === 'playing') return undefined;
    return s.error() ?? `${s.status()}…`;
  };

  return (
    <div
      class={[styles.stage, props.class].filter(Boolean).join(' ')}
      tabIndex={0}
      aria-label="Camera view: arrow keys pan and tilt while held"
      onKeyDown={(event) => {
        const arrow = arrowFor(event.key);
        if (!arrow) return;
        event.preventDefault();
        if (!event.repeat) hold.press(arrow.direction);
      }}
      onKeyUp={(event) => {
        const arrow = arrowFor(event.key);
        if (arrow) hold.release(arrow.direction);
      }}
      onFocusOut={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          hold.releaseAll();
        }
      }}
    >
      <canvas ref={canvas} class={styles.video} />
      <Show when={ptzError() ?? status()}>
        {(text) => <p class={`${styles.overlay} ${ptzError() ? styles.error : ''}`}>{text()}</p>}
      </Show>
      <For each={ARROWS}>
        {(arrow) => (
          <button
            type="button"
            class={`${styles.arrow} ${styles[arrow.direction.toLowerCase()]}`}
            aria-label={arrow.label}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              hold.press(arrow.direction);
            }}
            onPointerUp={() => hold.release(arrow.direction)}
            onPointerCancel={() => hold.release(arrow.direction)}
            onLostPointerCapture={() => hold.release(arrow.direction)}
          >
            <span class={styles.glyph}>{arrow.glyph}</span>
          </button>
        )}
      </For>
    </div>
  );
}
