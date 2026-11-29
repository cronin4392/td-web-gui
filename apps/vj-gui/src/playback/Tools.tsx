/**
 * The narrow right-hand column: the Color schemes and audio bands the Input
 * project owns. Renders inside `InputProvider`.
 */

import type { JSX } from 'solid-js';
import { AudioMeter } from './AudioMeter';
import { ColorSelector } from './ColorSelector';
import { inputInstance } from './layers';
import { loaderInstances } from './wire';
import { PanelHeader } from '@/ui/PanelHeader';
import styles from './Tools.module.css';

export function Tools(): JSX.Element {
  return (
    <div class={styles.tools}>
      <PanelHeader title="Tools" />
      <ColorSelector class={styles.schemes} />
      <AudioMeter />
      {/* Hidden for now — re-enable by dropping `u-hidden`. */}
      <p class={`${styles.binding} u-hidden`}>
        Bound to{' '}
        {[inputInstance, ...loaderInstances].map((inst) => `${inst.id} at ${inst.url}`).join(' · ')}
      </p>
    </div>
  );
}
