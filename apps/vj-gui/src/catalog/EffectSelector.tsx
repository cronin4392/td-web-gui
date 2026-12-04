import { For, Show, createMemo, createSignal, type JSX } from 'solid-js';
import {
  fetchEffectCatalog,
  setEffectFavorite,
  setEffectHidden,
  syncEffectCatalog,
} from './effects-api';
import type { Effect, EffectCatalog } from '@domain/catalog/effect';
import { useCatalogRevision } from './CatalogRevision';
import { createCatalogPicker } from './createCatalogPicker';
import { usePlayback } from '@/playback/PlaybackProvider';
import { createUsageSort } from '@/usage/createUsageSort';
import { PickerToolbar } from './PickerToolbar';
import { PanelHeader } from '@/ui/PanelHeader';
import { createContextMenu, type MenuItems } from '@/ui/ContextMenu';
import { setDraggedEntry } from '@/pages/dnd';
import { usePickerClipboard } from '@/pages/PickerClipboard';
import styles from './EffectSelector.module.css';

export function EffectSelector(): JSX.Element {
  const { loadTox } = usePlayback();
  const pickerClipboard = usePickerClipboard();
  const picker = createCatalogPicker<EffectCatalog>({
    fetch: fetchEffectCatalog,
    sync: syncEffectCatalog,
    initialValue: [],
    load: loadTox,
    onChange: useCatalogRevision().bump,
  });
  const menu = createContextMenu();
  const usage = createUsageSort('effect');

  const [search, setSearch] = createSignal('');
  const query = createMemo(() => search().trim().toLowerCase());

  const visibleEffects = createMemo(() => {
    const needle = query();
    const showHidden = picker.showHidden();
    const visible = picker
      .catalog()
      .filter(
        (effect) => (showHidden || !effect.hidden) && effect.name.toLowerCase().includes(needle),
      );
    return usage.sorted(visible, (effect) => effect.name);
  });

  /** Favorites are a second view of the same effects, not a slice taken out of
   * the list — an effect stays where the muscle memory left it. The search
   * never touches them: they are the shortcut you reach for instead of typing. */
  const favorites = createMemo(() =>
    picker.catalog().filter((effect) => effect.favorite && (picker.showHidden() || !effect.hidden)),
  );

  function effectMenu(effect: Effect): MenuItems {
    return [
      {
        label: 'Copy',
        onSelect: () => pickerClipboard.copy({ kind: 'effect', name: effect.name }),
      },
      'separator',
      {
        label: 'Favorite',
        checked: effect.favorite,
        onSelect: () => void picker.edit(() => setEffectFavorite(effect.name, !effect.favorite)),
      },
      {
        label: effect.hidden ? 'Show' : 'Hide',
        checked: effect.hidden,
        onSelect: () => void picker.edit(() => setEffectHidden(effect.name, !effect.hidden)),
      },
    ];
  }

  function row(effect: Effect): JSX.Element {
    return (
      <div
        class={styles.row}
        data-hidden={effect.hidden}
        draggable={true}
        onDragStart={(event) => {
          if (event.dataTransfer) {
            setDraggedEntry(event.dataTransfer, { kind: 'effect', name: effect.name });
          }
        }}
        onContextMenu={(event) => menu.open(event, effectMenu(effect))}
      >
        <button
          type="button"
          class={styles.effect}
          title={effect.name}
          disabled={!effect.path}
          onClick={() => {
            setSearch('');
            void picker.loadTox(effect.path);
          }}
        >
          {effect.name}
        </button>
      </div>
    );
  }

  return (
    <section class={styles.selector}>
      <PanelHeader title="Effects">
        <PickerToolbar
          refreshing={picker.refreshing()}
          showHidden={picker.showHidden()}
          usage={usage}
          error={picker.error()}
          onRefresh={() => void picker.refresh()}
          onToggleShowHidden={() => picker.toggleShowHidden()}
        />
      </PanelHeader>

      <Show when={favorites().length > 0}>
        <div class={`${styles.list} ${styles.favorites}`}>
          <For each={favorites()}>{row}</For>
        </div>
      </Show>

      <input
        type="search"
        class={styles.search}
        placeholder="Search"
        aria-label="Search effects"
        value={search()}
        onInput={(event) => setSearch(event.currentTarget.value)}
      />

      <div class={styles.list}>
        <For
          each={visibleEffects()}
          fallback={<p class={styles.empty}>{query() ? 'No effects match.' : 'No effects yet.'}</p>}
        >
          {row}
        </For>
      </div>

      {menu.element}
    </section>
  );
}
