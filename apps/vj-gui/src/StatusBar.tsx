import type { JSX } from 'solid-js';
import { CameraButton } from './camera/CameraButton';
import { AudioMeter } from './playback/AudioMeter';
import { BeatPeriod } from './playback/BeatPeriod';
import { BpmReadout } from './playback/BpmReadout';
import { Clock } from './ui/Clock';
import { createContextMenu, type MenuItems } from './ui/ContextMenu';
import { FullscreenButton } from './ui/FullscreenButton';
import { PanelHeaderButton } from './ui/PanelHeader';
import { LiveToggle } from './usage/LiveToggle';
import styles from './StatusBar.module.css';
import { Icon } from './ui/Icon';

const LINKS: MenuItems = [
  { label: 'Router', url: 'http://192.168.8.1/' },
  { label: 'Webcam', url: 'http://192.168.8.202/' },
].map(({ label, url }) => ({
  label,
  onSelect: () => void window.open(url, '_blank', 'noopener'),
}));

function LinksMenu(): JSX.Element {
  const menu = createContextMenu();
  return (
    <>
      <PanelHeaderButton
        label="Links"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          menu.open(event, LINKS, { x: box.left, y: box.top });
        }}
      >
        <Icon>
          <path d="M1 3.5h14M1 8h14M1 12.5h14" />
        </Icon>
      </PanelHeaderButton>
      {menu.element}
    </>
  );
}

export function StatusBar(props: { class?: string }): JSX.Element {
  return (
    <footer class={[styles.bar, props.class].filter(Boolean).join(' ')}>
      <div class={styles.group}>
        <LinksMenu />
        <LiveToggle />
        <CameraButton />
        <FullscreenButton />
      </div>
      <div class={styles.group}>
        <BpmReadout />
        <BeatPeriod />
        <AudioMeter />
        <Clock />
      </div>
    </footer>
  );
}
