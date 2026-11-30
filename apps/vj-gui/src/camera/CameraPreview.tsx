import type { JSX } from 'solid-js';
import { cameraApi } from './camera-api';
import { DEFAULT_STREAM } from './CameraDialog';
import { CameraStage } from './CameraStage';
import styles from './CameraPreview.module.css';

export function CameraPreview(): JSX.Element {
  return (
    <div class={styles.panel}>
      <CameraStage api={cameraApi} subtype={DEFAULT_STREAM} class={styles.stage} />
    </div>
  );
}
