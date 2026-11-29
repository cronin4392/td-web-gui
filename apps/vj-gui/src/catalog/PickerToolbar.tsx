import { Show, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import type { UsageSort } from '@/usage/createUsageSort';
import { UsageSortButton } from '@/usage/UsageSortButton';
import styles from './PickerToolbar.module.css';

export function PickerToolbar(props: {
  refreshing: boolean;
  showHidden: boolean;
  usage: UsageSort;
  error?: string;
  onRefresh: () => void;
  onToggleShowHidden: () => void;
  children?: JSX.Element;
}): JSX.Element {
  return (
    <>
      <Show when={props.error}>{(message) => <p class={styles.error}>{message()}</p>}</Show>
      <PanelHeaderButton
        label={props.refreshing ? 'Refreshing…' : 'Refresh'}
        disabled={props.refreshing}
        onClick={() => props.onRefresh()}
      >
        ↻
      </PanelHeaderButton>
      <PanelHeaderButton
        label={props.showHidden ? 'Hide hidden' : 'Show hidden'}
        pressed={props.showHidden}
        onClick={() => props.onToggleShowHidden()}
      >
        <svg
          viewBox="0 0 16 16"
          width="14"
          height="14"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M1 8s2.5-4.5 7-4.5S15 8 15 8s-2.5 4.5-7 4.5S1 8 1 8z" />
          <circle cx="8" cy="8" r="2" />
        </svg>
      </PanelHeaderButton>
      {props.children}
      <UsageSortButton usage={props.usage} />
    </>
  );
}
