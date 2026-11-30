import type { JSX } from 'solid-js';
import { cameraApi } from './camera-api';
import { DEFAULT_STREAM } from './CameraDialog';
import { CameraStage } from './CameraStage';
import styles from './CameraPreview.module.css';

export function CameraPreview(props: { class?: string }): JSX.Element {
  return (
    <div class={[styles.panel, props.class].filter(Boolean).join(' ')}>
      <CameraStage api={cameraApi} subtype={DEFAULT_STREAM} class={styles.stage} />
    </div>
  );
}
