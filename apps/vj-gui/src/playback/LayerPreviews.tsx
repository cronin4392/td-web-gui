import { For, Show, createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js';
import { unescapeNewlines, type SelectOption } from 'td-core';
import { useTextState } from '@/textstate/context';
import { RigClearHandler } from '@/textstate/RigClearHandler';
import { TextDelivery } from '@/textstate/TextDelivery';
import { sceneThumbnailUrlFrom } from '@domain/catalog/thumbnail';
import { toxName } from '@domain/catalog/tox';
import { RadioButton } from '@/ui/RadioButton';
import { RadioGroup } from '@/ui/RadioGroup';
import { isZLayer, layerNumber, zLayerNumber, type LayerId } from './layers';
import {
  activeSceneFolder,
  COLOR_OPTIONS,
  LAYOUT_OPTIONS,
  LOADER_STREAM,
  layerIdForLoader,
  loaderInstances,
  performanceStat,
  type LoaderId,
} from './wire';
import { LoaderClient, LoaderProvider } from './clients';
import { usePlayback } from './PlaybackProvider';
import {
  atLeast,
  under,
  COOK_TIME_LIMITS,
  FPS_LIMITS,
  GPU_MEMORY_LIMITS,
  type Health,
} from './health';
import { PanelHeader } from '@/ui/PanelHeader';
import styles from './LayerPreviews.module.css';

export function LayerPreviews(props: { class?: string }): JSX.Element {
  const zTopDown = loaderInstances
    .filter((loader) => isZLayer(layerIdForLoader(loader.id)))
    .reverse();
  // Top of the column is the last layer, matching the rig's stacking order —
  // the layer nearest the audience sits nearest the top of the screen. The Z
  // layers sit above the lot of them, which is where they sit in the mix too.
  const topDown = loaderInstances
    .filter((loader) => !isZLayer(layerIdForLoader(loader.id)))
    .reverse();
  return (
    <div class={[styles.column, props.class].filter(Boolean).join(' ')}>
      <PanelHeader title="Layers" />
      <div class={styles.zRows}>
        <For each={zTopDown}>{(loader) => <LayerPreview loader={loader.id} compact />}</For>
      </div>
      <div class={styles.grid}>
        <For each={topDown}>{(loader) => <LayerPreview loader={loader.id} />}</For>
      </div>
    </div>
  );
}

/**
 * One Layer's preview — its picture and its stats, behind its own provider.
 * Rendered once per entry in `loaderInstances`, so each Layer gets its own
 * socket, its own WebRTC peer, and its own reconnect clock; drop one Layer's
 * `.toe` and only that Layer preview goes dark.
 *
 * `compact` skips the WebRTC peer entirely rather than merely hiding the video:
 * a Z layer is held rather than performed, so it is not worth a stream.
 *
 * The body is a separate component because `useVideo()` reads the nearest
 * provider from context, and the provider isn't in context until inside it.
 */
function LayerPreview(props: { loader: LoaderId; compact?: boolean }): JSX.Element {
  const { selectedLayer, selectLayer } = usePlayback();
  const layer = layerIdForLoader(props.loader);
  const Body = props.compact ? CompactLayerBody : LayerBody;
  return (
    <LoaderProvider loader={props.loader} video={!props.compact}>
      <TextDelivery layer={layer} />
      <RigClearHandler layer={layer} />
      <Body layer={layer} active={layer === selectedLayer()} onSelect={() => selectLayer(layer)} />
    </LoaderProvider>
  );
}

/**
 * The same markup for every Layer — its names come from the one `LoaderParams`
 * schema, and the provider above decides which process answers them.
 */
function LayerBody(props: { layer: LayerId; active: boolean; onSelect: () => void }): JSX.Element {
  const video = LoaderClient.useVideo();
  const scene = createActiveScene();
  const level = LoaderClient.signal('level');
  publishConnection(props.layer);

  return (
    <figure
      ref={revealWhenActive(() => props.active)}
      class={styles.layerPreview}
      data-active={props.active}
    >
      <div class={styles.params}>
        <ParamRadios
          layer={props.layer}
          name="layout"
          label="Layout"
          prefix="L"
          options={LAYOUT_OPTIONS}
        />
        <ParamRadios
          layer={props.layer}
          name="color"
          label="Color"
          prefix="C"
          options={COLOR_OPTIONS}
        />
        <ClearLayer layer={props.layer} />
      </div>
      <div class={styles.frame}>
        <button type="button" class={styles.picture} onClick={props.onSelect}>
          <Show when={video.stream(LOADER_STREAM)} keyed>
            {(_stream) => <LoaderClient.Video stream={LOADER_STREAM} />}
          </Show>
          <Show when={video.streamStatus(LOADER_STREAM) !== 'connected'}>
            <SceneThumbnail scene={scene} />
            {/* 'off' is the toggle below doing what it was asked; the checkbox
              already says so, and an "off…" scrim would just hide the picture. */}
            <Show when={video.streamStatus(LOADER_STREAM) !== 'off'}>
              <div class={styles.overlay}>{video.streamStatus(LOADER_STREAM)}…</div>
            </Show>
          </Show>
          <div class={styles.layerKey}>
            <span>{layerNumber(props.layer)}</span>
          </div>
          <LayerOverrideLines layer={props.layer} />
          <SceneName path={scene.path()} />
        </button>
        <PreviewStats />
        <LoaderClient.StreamToggle
          stream={LOADER_STREAM}
          aria-label={`Layer ${props.layer} video`}
          class={styles.streamToggle}
        />
      </div>
      <div class={styles.level} style={levelStyle(level.value())} />
    </figure>
  );
}

function LayerOverrideLines(props: { layer: LayerId }): JSX.Element {
  const { state } = useTextState();
  const lines = () =>
    (state.overrides[props.layer] ?? [])
      .slice(0, 2)
      .map((text) => unescapeNewlines(text).trim())
      .filter(Boolean);
  return (
    <span class={styles.overrides}>
      <For each={lines()}>{(line) => <span class={styles.overrideLine}>{line}</span>}</For>
    </span>
  );
}

function CompactLayerBody(props: {
  layer: LayerId;
  active: boolean;
  onSelect: () => void;
}): JSX.Element {
  const activeScene = LoaderClient.signal('activeScene');
  const level = LoaderClient.signal('level');
  publishConnection(props.layer);

  return (
    <div
      ref={revealWhenActive(() => props.active)}
      class={styles.zRow}
      data-active={props.active}
      style={levelStyle(level.value())}
    >
      <button
        type="button"
        class={styles.zSelect}
        onClick={props.onSelect}
        aria-label={`Layer ${props.layer}`}
      >
        <Show when={isZLayer(props.layer) && props.layer} keyed>
          {(layer) => <span class={styles.zKey}>{zLayerNumber(layer)}</span>}
        </Show>
        <span class={styles.zName} title={activeScene.value()}>
          {toxName(activeScene.value()) ?? '—'}
        </span>
        <StatDots />
      </button>
      <ClearLayer layer={props.layer} icon />
    </div>
  );
}

/**
 * Scrolls a layer back into the previews column when it becomes the selected
 * one, so selecting from anywhere but its preview — the scene picker, a MIDI
 * pad — doesn't leave the operator watching a preview scrolled out of sight.
 * `nearest` so an already-visible preview stays exactly where it is.
 */
function revealWhenActive(active: () => boolean): (figure: HTMLElement) => void {
  let figure: HTMLElement | undefined;
  createEffect(() => {
    if (active()) figure?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  return (element) => {
    figure = element;
  };
}

/**
 * Publishes this loader's connection to `PlaybackProvider`, because the scene
 * picker sits outside every Loader provider and still has to call this instance.
 * Only reachable from in here.
 */
function publishConnection(layer: LayerId): void {
  const { registerConnection } = usePlayback();
  registerConnection(layer, LoaderClient.useConnection());
  onCleanup(() => registerConnection(layer, undefined));
}

function createActiveScene() {
  const activeScene = LoaderClient.signal('activeScene');
  // A scene folder is not guaranteed to hold a thumbnail.jpg, and the server
  // refuses one outside the library — either way the picture falls back to black
  // rather than a broken-image glyph.
  const [broken, setBroken] = createSignal<string>();
  // Cleared whenever the layer moves to another scene, so a thumbnail the
  // server missed once is asked for again next time that scene comes up rather
  // than staying black for the life of the page.
  createEffect(
    on(
      () => activeScene.value(),
      () => setBroken(undefined),
      { defer: true },
    ),
  );
  const thumbnail = () => {
    const folder = activeSceneFolder(activeScene.value());
    const url = folder ? sceneThumbnailUrlFrom(folder) : undefined;
    return url && url !== broken() ? url : undefined;
  };
  return { path: () => activeScene.value(), thumbnail, markBroken: setBroken };
}

type ActiveScene = ReturnType<typeof createActiveScene>;

function SceneThumbnail(props: { scene: ActiveScene }): JSX.Element {
  return (
    <Show when={props.scene.thumbnail()}>
      {(url) => (
        <img
          src={url()}
          alt=""
          class={styles.thumbnail}
          onError={() => props.scene.markBroken(url())}
        />
      )}
    </Show>
  );
}

function SceneName(props: { path: string | undefined }): JSX.Element {
  return (
    <span class={styles.sceneName} title={props.path}>
      {toxName(props.path) ?? '—'}
    </span>
  );
}

function levelStyle(level: number | undefined): JSX.CSSProperties {
  return { '--level': `${Math.min(Math.max(level ?? 0, 0), 1) * 100}%` };
}

/**
 * A menu param as a column of position codes — `L1`/`L2`/`L3`, `C1`–`C4` —
 * because the previews column leaves no room for "Split X". The number is the option's
 * place in {@link LAYOUT_OPTIONS} / {@link COLOR_OPTIONS}, so reordering either
 * list renumbers codes the operator plays from memory.
 */
function ParamRadios(props: {
  layer: LayerId;
  name: 'layout' | 'color';
  label: string;
  prefix: string;
  options: readonly SelectOption[];
}): JSX.Element {
  const binding = LoaderClient.signal(props.name);
  return (
    // Named per layer as well as per param: one shared name would make all
    // eight Layer previews a single radio group.
    <RadioGroup
      name={`layer-${props.layer}-${props.name}`}
      direction="vertical"
      label={`Layer ${props.layer} ${props.label}`}
    >
      <For each={props.options}>
        {(option, index) => (
          <RadioButton
            checked={binding.value() === option.value}
            onSelect={() => binding.setValue(option.value)}
          >
            {`${props.prefix}${index() + 1}`}
          </RadioButton>
        )}
      </For>
    </RadioGroup>
  );
}

/**
 * Puts a layer back to nothing: the Loader swaps in its blank tox, and the
 * overrides, layout and color the operator laid over the last scene go with it.
 * The Loader resets its own layout and color as it clears, but both are written
 * from here too so the radios move on the press rather than on TD's echo.
 *
 * `icon` is the Z layers' version — the same clear, at the end of the row,
 * because a Z layer preview has no param column to sit under. It still resets
 * layout and color: they are not on the Z layer preview, but they are on its loader.
 */
function ClearLayer(props: { layer: LayerId; icon?: boolean }): JSX.Element {
  const connection = LoaderClient.useConnection();
  const layout = LoaderClient.signal('layout');
  const color = LoaderClient.signal('color');
  const textState = useTextState();

  function clear(): void {
    void connection
      .call('clearScene')
      .catch((error: unknown) => console.warn('[vj-gui] clear failed', error));
    layout.setValue(LAYOUT_OPTIONS[0].value);
    color.setValue(COLOR_OPTIONS[0].value);
    textState.clearOverrides(props.layer);
  }

  return (
    <button
      type="button"
      class={props.icon ? styles.clearIcon : styles.clear}
      onClick={clear}
      aria-label={`Clear layer ${props.layer}`}
    >
      {props.icon ? '×' : 'Clear'}
    </button>
  );
}

interface Stat {
  label: string;
  name: string;
  format: (value: number) => string;
  health: (value: number) => Health;
}

const STATS: readonly Stat[] = [
  { label: 'FPS', name: 'fps', format: (v) => v.toFixed(0), health: (v) => atLeast(v, FPS_LIMITS) },
  {
    label: 'Cook',
    name: 'cookTime',
    format: (v) => `${v.toFixed(1)}ms`,
    health: (v) => under(v, COOK_TIME_LIMITS),
  },
  {
    label: 'GPU Mem',
    name: 'gpu_mem_used',
    format: (v) => `${v.toFixed(0)}MB`,
    health: (v) => under(v, GPU_MEMORY_LIMITS),
  },
];

const healthColor: Record<Health, string | undefined> = {
  good: styles.good,
  warn: styles.warn,
  bad: styles.bad,
};

function dotColor(stat: Stat, value: number | undefined): string | undefined {
  return value === undefined ? styles.unknown : healthColor[stat.health(value)];
}

function PreviewStats(): JSX.Element {
  const stats = LoaderClient.signal('performance');
  // `pointer-events: none` so the overlay never swallows the click that selects
  // the layer — the picture underneath still drives the hover that reveals it.
  return (
    <table class={styles.stats}>
      <tbody>
        <For each={STATS}>
          {(stat) => <StatRow stat={stat} value={performanceStat(stats.value(), stat.name)} />}
        </For>
      </tbody>
    </table>
  );
}

function StatRow(props: { stat: Stat; value: number | undefined }): JSX.Element {
  return (
    <tr>
      <td class={styles.dotCell}>
        <span aria-hidden="true" class={`${styles.dot} ${dotColor(props.stat, props.value)}`} />
      </td>
      <th class={styles.statLabel}>{props.stat.label}</th>
      <td class={styles.statValue}>
        {props.value === undefined ? '' : props.stat.format(props.value)}
      </td>
    </tr>
  );
}

function StatDots(): JSX.Element {
  const stats = LoaderClient.signal('performance');
  return (
    <span class={styles.zDots}>
      <For each={STATS}>
        {(stat) => {
          const value = () => performanceStat(stats.value(), stat.name);
          const reading = () => {
            const v = value();
            return v === undefined ? stat.label : `${stat.label} ${stat.format(v)}`;
          };
          return <span class={`${styles.dot} ${dotColor(stat, value())}`} title={reading()} />;
        }}
      </For>
    </span>
  );
}
