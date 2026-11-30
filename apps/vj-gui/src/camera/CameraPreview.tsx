import { createEffect, createSignal, onCleanup, Show, type JSX } from 'solid-js';
import { CameraDialog, DEFAULT_STREAM } from './CameraDialog';
import { createCameraStream, type CameraStream } from './stream';
import styles from './CameraPreview.module.css';

export function CameraPreview(props: { class?: string }): JSX.Element {
  const [open, setOpen] = createSignal(false);
  const [stream, setStream] = createSignal<CameraStream>();
  let canvas!: HTMLCanvasElement;

  // Paused while the dialog is open: each stream is its own RTSP session on the
  // camera, and the dialog's covers this one anyway.
  createEffect(() => {
    if (open()) return;
    const next = createCameraStream({ subtype: DEFAULT_STREAM, canvas });
    setStream(next);
    onCleanup(() => next.close());
  });

  const overlay = () => {
    const s = stream();
    if (!s || s.status() === 'playing') return undefined;
    return s.error() ?? `${s.status()}…`;
  };

  return (
    <div class={[styles.panel, props.class].filter(Boolean).join(' ')}>
      <button
        type="button"
        class={styles.preview}
        aria-label="Open camera"
        title="Open camera"
        onClick={() => setOpen(true)}
      >
        <canvas ref={canvas} class={styles.video} />
        <Show when={overlay()}>{(text) => <span class={styles.overlay}>{text()}</span>}</Show>
      </button>
      <CameraDialog open={open()} onClose={() => setOpen(false)} />
    </div>
  );
}
