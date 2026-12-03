import { For, createSignal, type JSX } from 'solid-js';
import { SceneSelector } from '@/catalog/SceneSelector';
import { PagePicker } from './PagePicker';
import styles from './PickerSwitch.module.css';

const VIEWS = ['scenes', 'pages'] as const;
type View = (typeof VIEWS)[number];

const LABELS: Record<View, string> = { scenes: 'Scenes', pages: 'Pages' };

const STORAGE_KEY = 'vj-gui:picker-view';

function storedView(): View {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'pages' ? 'pages' : 'scenes';
  } catch {
    return 'scenes';
  }
}

// Both stay mounted, so each keeps its search, its Tag or its Page across a swap.
export function PickerSwitch(props: { class?: string }): JSX.Element {
  const [view, setView] = createSignal<View>(storedView());

  function show(next: View): void {
    setView(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // The choice just isn't remembered.
    }
  }

  // Called once per picker: each header needs its own nodes.
  const tabs = (): JSX.Element => (
    <div class={styles.tabs} role="tablist" aria-label="Picker">
      <For each={VIEWS}>
        {(tab) => (
          <button
            type="button"
            role="tab"
            class={styles.tab}
            aria-selected={view() === tab}
            onClick={() => show(tab)}
          >
            {LABELS[tab]}
          </button>
        )}
      </For>
    </div>
  );

  return (
    <>
      <SceneSelector class={props.class} hidden={view() !== 'scenes'} heading={tabs()} />
      <PagePicker class={props.class} hidden={view() !== 'pages'} heading={tabs()} />
    </>
  );
}
