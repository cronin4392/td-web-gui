import { Show, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import type { UsageSort } from '@/usage/createUsageSort';
import { UsageSortButton } from '@/usage/UsageSortButton';
import styles from './PickerToolbar.module.css';
import { EyeIcon } from '@/ui/EyeIcon';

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
        <EyeIcon open />
      </PanelHeaderButton>
      {props.children}
      <UsageSortButton usage={props.usage} />
    </>
  );
}
