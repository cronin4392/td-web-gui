import type { JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import { useLiveMode } from './LiveMode';
import styles from './LiveToggle.module.css';

const STATES = {
  off: { label: 'Live off', title: 'Start tracking usage' },
  tracking: { label: 'Live', title: 'Tracking usage' },
  paused: { label: 'Paused', title: 'Tracking paused until the next change' },
} as const;

export function LiveToggle(): JSX.Element {
  const live = useLiveMode();
  const state = () => (!live.status().on ? 'off' : live.status().paused ? 'paused' : 'tracking');
  return (
    <PanelHeaderButton
      wide
      label={STATES[state()].label}
      title={STATES[state()].title}
      pressed={live.status().on}
      class={state() === 'paused' ? styles.paused : undefined}
      onClick={() => live.toggle()}
    >
      {STATES[state()].label}
    </PanelHeaderButton>
  );
}
