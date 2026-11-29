import { createEffect, createMemo, on, onCleanup, type JSX } from 'solid-js';
import { HEARTBEAT_MS, isOn, type UsageReport } from '@domain/usage/usage';
import { InputClient } from '@/playback/clients';
import { layerIds } from '@/playback/layers';
import { usePlayback } from '@/playback/PlaybackProvider';
import { useLiveMode } from './LiveMode';
import { postReport } from './usage-api';

/** Must render inside `PlaybackProvider` and `LiveModeProvider`. */
export function UsageReporter(): JSX.Element {
  const { connections } = usePlayback();
  const input = InputClient.useConnection();
  const activeScheme = InputClient.signal('activeColorScheme');
  // As for a Loader below: a dropped Input project keeps its last value, and must not go on being reported.
  const scheme = () => (input.status() === 'synced' ? (activeScheme.value() ?? '') : '');
  const live = useLiveMode();

  // Memoized, like PlaybackProvider's level binding: `signal()` warns on every call for a read-only name.
  const layers = createMemo(() =>
    layerIds.flatMap((layer) => {
      const connection = connections()[layer];
      if (!connection) return [];
      const level = connection.signal('level');
      return [
        {
          layer,
          synced: () => connection.status() === 'synced',
          activeScene: connection.signal('activeScene'),
          level,
          // `level` arrives frame by frame; only crossing the off level is worth a post.
          on: createMemo(() => isOn(level.value() ?? 0)),
          layout: connection.signal('layout'),
          color: connection.signal('color'),
        },
      ];
    }),
  );

  // A Loader that dropped keeps its last values, and would read as still playing.
  const reporting = () => layers().filter((layer) => layer.synced());

  function report(): UsageReport {
    return {
      layers: reporting().map((layer) => ({
        layer: layer.layer,
        activeScene: layer.activeScene.value() ?? '',
        level: layer.level.value() ?? 0,
        layout: layer.layout.value() ?? '',
        color: layer.color.value() ?? '',
      })),
      activeColorScheme: scheme(),
    };
  }

  const splitsASpan = createMemo(() =>
    JSON.stringify([
      reporting().map((layer) => [
        layer.layer,
        layer.activeScene.value(),
        layer.on(),
        layer.layout.value(),
        layer.color.value(),
      ]),
      scheme(),
    ]),
  );
  const isLive = createMemo(() => live.status().on);

  // One post in flight at a time, so two changes a few milliseconds apart cannot land out of order.
  let posting = false;
  let stale = false;
  function send(): void {
    if (posting) {
      stale = true;
      return;
    }
    posting = true;
    void postReport(report())
      .then(live.setStatus, (error: unknown) => console.warn('[vj-gui] usage report failed', error))
      .finally(() => {
        posting = false;
        if (!stale) return;
        stale = false;
        if (isLive()) send();
      });
  }

  createEffect(
    on([isLive, splitsASpan], ([liveNow]) => {
      if (!liveNow) return;
      send();
      const heartbeat = setInterval(send, HEARTBEAT_MS);
      onCleanup(() => clearInterval(heartbeat));
    }),
  );

  return null;
}
