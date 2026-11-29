import { createSignal, onCleanup, type JSX } from 'solid-js';
import { PanelHeaderButton } from './PanelHeader';

export function FullscreenButton(): JSX.Element {
  const [fullscreen, setFullscreen] = createSignal(document.fullscreenElement !== null);
  const sync = () => setFullscreen(document.fullscreenElement !== null);
  document.addEventListener('fullscreenchange', sync);
  onCleanup(() => document.removeEventListener('fullscreenchange', sync));

  function toggle(): void {
    const change = fullscreen()
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    change.catch((error: unknown) => console.warn('[vj-gui] fullscreen failed', error));
  }

  return (
    <PanelHeaderButton
      label={fullscreen() ? 'Exit full screen' : 'Full screen'}
      pressed={fullscreen()}
      onClick={toggle}
    >
      <svg
        viewBox="0 0 16 16"
        width="14"
        height="14"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        aria-hidden="true"
      >
        <path d="M1.75 5.5V1.75H5.5M10.5 1.75h3.75V5.5M14.25 10.5v3.75H10.5M5.5 14.25H1.75V10.5" />
      </svg>
    </PanelHeaderButton>
  );
}
