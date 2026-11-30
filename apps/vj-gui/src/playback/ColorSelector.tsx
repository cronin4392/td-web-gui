import { createEffect, createSignal, For, Show, type JSX } from 'solid-js';
import { colorStopsGradient } from '@/ui/gradient';
import type { UsageSort } from '@/usage/createUsageSort';
import { InputClient } from './clients';
import { openColorGroup, parseColorGroups, schemesInGroup, type ColorGroup } from './colorSchemes';
import styles from './ColorSelector.module.css';

export function ColorSelector(props: { usage: UsageSort; class?: string }): JSX.Element {
  const connection = InputClient.useConnection();
  const active = InputClient.signal('activeColorScheme');
  const [groups, setGroups] = createSignal<ColorGroup[]>([]);
  // Not TD's `Activecolorgroup`: that is a bind-mode par td-core refuses to write.
  const [pickedGroup, setPickedGroup] = createSignal<string>();
  const tabRefs = new Map<string, HTMLButtonElement>();

  createEffect(() => {
    if (connection.status() !== 'synced') return;
    void connection.call('colorSchemes').then(
      (value) => setGroups(parseColorGroups(value)),
      // Surfaced rather than thrown: the rest of the GUI works without a
      // catalog, and an old TD project simply has no `colorSchemes` handler.
      (error: unknown) => console.warn('[vj-gui] color schemes unavailable', error),
    );
  });

  const openGroup = () => openColorGroup(groups(), pickedGroup(), active.value());
  const openSchemes = () =>
    props.usage.sorted(schemesInGroup(groups(), openGroup()), (scheme) => scheme.path);

  function onTabKeyDown(event: KeyboardEvent, name: string) {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const names = groups().map((group) => group.name);
    const index = names.indexOf(name);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const next = names[(index + step + names.length) % names.length];
    if (next === undefined) return;
    setPickedGroup(next);
    tabRefs.get(next)?.focus();
  }

  return (
    <section class={[styles.schemes, props.class].filter(Boolean).join(' ')}>
      <div role="tablist" aria-label="Color groups" class={styles.tabs}>
        <For each={groups()}>
          {(group) => (
            <button
              ref={(el) => tabRefs.set(group.name, el)}
              type="button"
              role="tab"
              id={`color-group-${group.name}`}
              aria-selected={openGroup() === group.name}
              aria-controls="color-schemes"
              tabIndex={openGroup() === group.name ? 0 : -1}
              onClick={() => setPickedGroup(group.name)}
              onKeyDown={(event) => onTabKeyDown(event, group.name)}
              class={`${styles.tab} ${openGroup() === group.name ? styles.tabSelected : ''}`}
            >
              {group.name}
            </button>
          )}
        </For>
      </div>

      <div
        id="color-schemes"
        role="tabpanel"
        aria-labelledby={`color-group-${openGroup() ?? ''}`}
        class={styles.grid}
      >
        <For each={openSchemes()}>
          {(scheme) => (
            <button
              type="button"
              aria-label={scheme.name}
              title={scheme.name}
              aria-pressed={active.value() === scheme.path}
              disabled={active.readonly()}
              onClick={() => active.setValue(scheme.path)}
              class={`${styles.scheme} ${active.value() === scheme.path ? styles.schemeActive : ''}`}
            >
              <span
                class={styles.swatch}
                style={{ 'background-image': colorStopsGradient(scheme.stops) }}
              />
            </button>
          )}
        </For>
        <Show when={groups().length === 0}>
          <p class={styles.empty}>No color schemes.</p>
        </Show>
      </div>
    </section>
  );
}
