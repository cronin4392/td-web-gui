import { createEffect, createSignal, For, onCleanup, Show, type JSX } from 'solid-js';
import {
  IR_MODES,
  PICTURE_LEVELS,
  PROFILE_MODE_LABELS,
  PROFILES,
  type Profile,
  type StreamSubtype,
} from '@domain/camera/camera';
import { PanelHeader, PanelHeaderButton } from '@/ui/PanelHeader';
import { RadioButton } from '@/ui/RadioButton';
import { RadioGroup } from '@/ui/RadioGroup';
import { cameraApi, type CameraApi } from './camera-api';
import { CameraStage } from './CameraStage';
import { createCameraSettingsStore } from './settings';
import type { createCameraStream } from './stream';
import styles from './CameraDialog.module.css';

/** Edits to a profile only show while it runs, and the rig runs on Night. */
const DEFAULT_PROFILE: Profile = 'night';
/** The sub stream is off on this camera; the main one is the picture being tuned anyway. */
export const DEFAULT_STREAM: StreamSubtype = 'main';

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

  // Not deduplicated: pressing the current stream's button reconnects it.
  const [subtype, setSubtype] = createSignal<StreamSubtype>(DEFAULT_STREAM, { equals: false });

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
        <CameraStage api={props.api} subtype={subtype()} createStream={props.createStream} />

        <div class={styles.controls}>
          <Show when={store.error()}>{(message) => <p class={styles.error}>{message()}</p>}</Show>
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
