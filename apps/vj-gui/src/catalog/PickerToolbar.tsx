import { Show, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import type { UsageSort } from '@/usage/createUsageSort';
import { UsageSortButton } from '@/usage/UsageSortButton';
import styles from './PickerToolbar.module.css';
import { Icon } from '@/ui/Icon';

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
        <Icon stroke-linejoin="round">
          <path d="M1.75 8s2.5-4.75 6.25-4.75S14.25 8 14.25 8s-2.5 4.75-6.25 4.75S1.75 8 1.75 8z" />
          <circle cx="8" cy="8" r="2.25" />
        </Icon>
      </PanelHeaderButton>
      {props.children}
      <UsageSortButton usage={props.usage} />
    </>
  );
}
