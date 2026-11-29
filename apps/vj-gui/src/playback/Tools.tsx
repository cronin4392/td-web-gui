/**
 * The narrow right-hand column: the Color schemes, audio bands, tempo and beat
 * period the Input project owns. Renders inside `InputProvider`.
 */

import { createSignal, type JSX } from 'solid-js';
import { AudioMeter } from './AudioMeter';
import { BeatPeriod } from './BeatPeriod';
import { BpmReadout } from './BpmReadout';
import { ColorSelector } from './ColorSelector';
import { inputInstance } from './layers';
import { loaderInstances } from './wire';
import { CameraDialog } from '@/camera/CameraDialog';
import { PanelHeader, PanelHeaderButton } from '@/ui/PanelHeader';
import { LiveToggle } from '@/usage/LiveToggle';
import { UsageByLayer } from '@/usage/UsageByLayer';
import styles from './Tools.module.css';

function CameraIcon(): JSX.Element {
  return (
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
      <rect x="1.5" y="4.5" width="9" height="7" />
      <path d="M10.5 7.5l4-2v5l-4-2z" />
    </svg>
  );
}

export function Tools(): JSX.Element {
  const [cameraOpen, setCameraOpen] = createSignal(false);
  return (
    <div class={styles.tools}>
      <PanelHeader title="Tools">
        <UsageByLayer />
        <LiveToggle />
        <PanelHeaderButton label="Camera" onClick={() => setCameraOpen(true)}>
          <CameraIcon />
        </PanelHeaderButton>
      </PanelHeader>
      <CameraDialog open={cameraOpen()} onClose={() => setCameraOpen(false)} />
      <ColorSelector class={styles.schemes} />
      <AudioMeter />
      <div class={styles.tempo}>
        <BpmReadout />
        <BeatPeriod />
      </div>
      {/* Hidden for now — re-enable by dropping `u-hidden`. */}
      <p class={`${styles.binding} u-hidden`}>
        Bound to{' '}
        {[inputInstance, ...loaderInstances].map((inst) => `${inst.id} at ${inst.url}`).join(' · ')}
      </p>
    </div>
  );
}
