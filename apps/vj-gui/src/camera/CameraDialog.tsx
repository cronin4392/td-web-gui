import { createEffect, createSignal, For, onCleanup, Show, type JSX } from 'solid-js';
import {
  IR_MODES,
  PICTURE_LEVELS,
  PROFILE_MODE_LABELS,
  PROFILES,
  type Profile,
  type PtzDirection,
  type StreamSubtype,
} from '@domain/camera/camera';
import { PanelHeader, PanelHeaderButton } from '@/ui/PanelHeader';
import { RadioButton } from '@/ui/RadioButton';
import { RadioGroup } from '@/ui/RadioGroup';
import { cameraApi, type CameraApi } from './camera-api';
import { createPtzHold } from './ptz-hold';
import { createCameraSettingsStore } from './settings';
import { createCameraStream, type CameraStream } from './stream';
import styles from './CameraDialog.module.css';

const ARROWS: { direction: PtzDirection; label: string; glyph: string; key: string }[] = [
  { direction: 'Up', label: 'Tilt up', glyph: '▲', key: 'ArrowUp' },
  { direction: 'Down', label: 'Tilt down', glyph: '▼', key: 'ArrowDown' },
  { direction: 'Left', label: 'Pan left', glyph: '◀', key: 'ArrowLeft' },
  { direction: 'Right', label: 'Pan right', glyph: '▶', key: 'ArrowRight' },
];

/** Opening the dialog switches the camera here, since editing a profile only
 * shows while it runs; the rig lives on the Night profile. */
const DEFAULT_PROFILE: Profile = 'night';
/** The sub stream is off on this camera; the main one is the picture being tuned anyway. */
const DEFAULT_STREAM: StreamSubtype = 'main';

const STREAMS: { subtype: StreamSubtype; label: string }[] = [
  { subtype: 'main', label: 'Main' },
  { subtype: 'sub', label: 'Sub' },
];

function Level(props: {
  label: string;
  value: number;
  disabled?: boolean;
  onInput: (value: number) => void;
}): JSX.Element {
  return (
    <label class={styles.level}>
      <span>{props.label}</span>
      <input
        type="range"
        min="0"
        max="100"
        value={props.value}
        disabled={props.disabled}
        onInput={(event) => props.onInput(Number(event.currentTarget.value))}
      />
      <output>{props.value}</output>
    </label>
  );
}

export function CameraPanel(props: {
  api: CameraApi;
  onClose: () => void;
  createStream?: typeof createCameraStream;
}): JSX.Element {
  const store = createCameraSettingsStore(props.api);
  onCleanup(() => store.dispose());
  void store.load().then(() => {
    const current = store.settings();
    if (current && current.profile !== DEFAULT_PROFILE) store.update({ profile: DEFAULT_PROFILE });
  });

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

  // Not deduplicated: pressing the current stream's button reconnects it.
  const [subtype, setSubtype] = createSignal<StreamSubtype>(DEFAULT_STREAM, { equals: false });
  const [stream, setStream] = createSignal<CameraStream>();
  let canvas!: HTMLCanvasElement;
  createEffect(() => {
    const next = (props.createStream ?? createCameraStream)({ subtype: subtype(), canvas });
    setStream(next);
    onCleanup(() => next.close());
  });

  const overlay = () => {
    const s = stream();
    if (!s || s.status() === 'playing') return undefined;
    return s.error() ?? `${s.status()}…`;
  };

  function arrowFor(key: string) {
    return ARROWS.find((a) => a.key === key);
  }

  return (
    <section class={styles.panel}>
      <PanelHeader title="Camera">
        <For each={STREAMS}>
          {(s) => (
            <PanelHeaderButton
              wide
              label={`${s.label} stream`}
              pressed={subtype() === s.subtype}
              onClick={() => setSubtype(s.subtype)}
            >
              {s.label}
            </PanelHeaderButton>
          )}
        </For>
        <PanelHeaderButton label="Close camera" onClick={() => props.onClose()}>
          ×
        </PanelHeaderButton>
      </PanelHeader>

      <div class={styles.body}>
        <div
          class={styles.stage}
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
          <Show when={overlay()}>{(text) => <p class={styles.overlay}>{text()}</p>}</Show>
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

        <div class={styles.controls}>
          <Show when={ptzError() ?? store.error()}>
            {(message) => <p class={styles.error}>{message()}</p>}
          </Show>
          <Show when={store.settings()}>
            {(settings) => (
              <>
                <label class={styles.field}>
                  <span>Profile</span>
                  <select
                    class={styles.select}
                    onChange={(event) =>
                      store.update({ profile: event.currentTarget.value as Profile })
                    }
                  >
                    <For each={PROFILES}>
                      {(profile) => (
                        <option value={profile} selected={settings().profile === profile}>
                          {PROFILE_MODE_LABELS[profile]}
                        </option>
                      )}
                    </For>
                    <Show when={!(PROFILES as readonly string[]).includes(settings().profile)}>
                      <option value={settings().profile} selected disabled>
                        {PROFILE_MODE_LABELS[settings().profile]}
                      </option>
                    </Show>
                  </select>
                </label>

                <h3 class={styles.heading}>Picture</h3>
                <For each={PICTURE_LEVELS}>
                  {(key) => (
                    <Level
                      label={key}
                      value={settings().picture[key]}
                      onInput={(value) => store.update({ picture: { [key]: value } })}
                    />
                  )}
                </For>
                <PanelHeaderButton
                  wide
                  label="Mirror"
                  pressed={settings().picture.mirror}
                  class={styles.mirror}
                  onClick={() => store.update({ picture: { mirror: !settings().picture.mirror } })}
                >
                  Mirror
                </PanelHeaderButton>

                <h3 class={styles.heading}>IR light</h3>
                <RadioGroup name="ir-mode" direction="horizontal" label="IR light mode">
                  <For each={IR_MODES}>
                    {(mode) => (
                      <RadioButton
                        checked={settings().ir.mode === mode}
                        onSelect={() => store.update({ ir: { mode } })}
                      >
                        {mode}
                      </RadioButton>
                    )}
                  </For>
                </RadioGroup>
                <Level
                  label="intensity"
                  value={settings().ir.intensity}
                  disabled={settings().ir.mode !== 'Manual'}
                  onInput={(value) => store.update({ ir: { intensity: value } })}
                />
              </>
            )}
          </Show>
        </div>
      </div>
    </section>
  );
}

export function CameraDialog(props: { open: boolean; onClose: () => void }): JSX.Element {
  let dialog!: HTMLDialogElement;

  createEffect(() => {
    if (props.open && !dialog.open) dialog.showModal();
    else if (!props.open && dialog.open) dialog.close();
  });

  return (
    <dialog
      ref={dialog}
      class={styles.dialog}
      aria-label="Camera"
      closedby="any"
      onClose={() => props.onClose()}
    >
      <Show when={props.open}>
        <CameraPanel api={cameraApi} onClose={() => dialog.close()} />
      </Show>
    </dialog>
  );
}
