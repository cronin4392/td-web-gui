import type { JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import type { UsageSort } from './createUsageSort';

export function UsageSortButton(props: { usage: UsageSort }): JSX.Element {
  return (
    <PanelHeaderButton
      label={props.usage.byUsage() ? 'Stop sorting by usage' : 'Sort by usage'}
      pressed={props.usage.byUsage()}
      onClick={() => props.usage.toggle()}
    >
      ⇅
    </PanelHeaderButton>
  );
}
