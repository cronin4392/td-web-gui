import { createSignal, type Accessor } from 'solid-js';
import type { CameraSettings, CameraSettingsPatch } from '@domain/camera/camera';
import type { CameraApi } from './camera-api';

export interface CameraSettingsStore {
  settings: Accessor<CameraSettings | undefined>;
  error: Accessor<string | undefined>;
  load: () => Promise<void>;
  /** Applies at once on screen; the camera gets the merged patch after a pause. */
  update: (patch: CameraSettingsPatch) => void;
  dispose: () => void;
}

const DEBOUNCE_MS = 150;

function merge(into: CameraSettingsPatch, patch: CameraSettingsPatch): CameraSettingsPatch {
  const out: CameraSettingsPatch = {};
  const profile = patch.profile ?? into.profile;
  if (profile) out.profile = profile;
  if (into.picture || patch.picture) out.picture = { ...into.picture, ...patch.picture };
  if (into.ir || patch.ir) out.ir = { ...into.ir, ...patch.ir };
  return out;
}

function applied(current: CameraSettings, patch: CameraSettingsPatch): CameraSettings {
  return {
    profile: patch.profile ?? current.profile,
    picture: { ...current.picture, ...patch.picture },
    ir: { ...current.ir, ...patch.ir },
  };
}

export function createCameraSettingsStore(
  api: Pick<CameraApi, 'fetchSettings' | 'saveSettings'>,
): CameraSettingsStore {
  const [settings, setSettings] = createSignal<CameraSettings>();
  const [error, setError] = createSignal<string>();
  let pending: CameraSettingsPatch = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  let saving = false;
  let disposed = false;

  function fail(err: unknown): void {
    setError(err instanceof Error ? err.message : String(err));
  }

  const hasPending = () => Object.keys(pending).length > 0;

  function show(fresh: CameraSettings): void {
    setSettings(hasPending() ? applied(fresh, pending) : fresh);
  }

  async function flush(): Promise<void> {
    timer = undefined;
    if (saving) {
      if (!disposed) schedule();
      return;
    }
    const patch = pending;
    pending = {};
    saving = true;
    try {
      const fresh = await api.saveSettings(patch);
      if (!disposed) {
        show(fresh);
        setError(undefined);
      }
    } catch (err) {
      if (disposed) return;
      fail(err);
      const fresh = await api.fetchSettings().catch(() => undefined);
      if (fresh && !disposed) show(fresh);
    } finally {
      saving = false;
      if (disposed && hasPending()) void flush();
    }
  }

  function schedule(): void {
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => void flush(), DEBOUNCE_MS);
  }

  return {
    settings,
    error,
    async load() {
      try {
        setSettings(await api.fetchSettings());
        setError(undefined);
      } catch (err) {
        fail(err);
      }
    },
    update(patch) {
      const current = settings();
      if (!current || disposed) return;
      setSettings(applied(current, patch));
      pending = merge(pending, patch);
      schedule();
    },
    dispose() {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
      if (!saving && hasPending()) void flush();
    },
  };
}
