import type { JSX } from 'solid-js';
import { PanelHeader } from '@/ui/PanelHeader';
import { createUsageSort } from '@/usage/createUsageSort';
import { UsageSortButton } from '@/usage/UsageSortButton';
import { ColorSelector } from './ColorSelector';
import { inputInstance } from './layers';
import { loaderInstances } from './wire';
import styles from './ColorsPanel.module.css';

export function ColorsPanel(props: { class?: string }): JSX.Element {
  const usage = createUsageSort('scheme');
  return (
    <div class={[styles.colors, props.class].filter(Boolean).join(' ')}>
      <PanelHeader title="Colors">
        <UsageSortButton usage={usage} />
      </PanelHeader>
      <ColorSelector usage={usage} class={styles.schemes} />
      {/* Hidden for now — re-enable by dropping `u-hidden`. */}
      <p class={`${styles.binding} u-hidden`}>
        Bound to{' '}
        {[inputInstance, ...loaderInstances].map((inst) => `${inst.id} at ${inst.url}`).join(' · ')}
      </p>
    </div>
  );
}
