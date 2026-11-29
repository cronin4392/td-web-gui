import { createSignal, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import { CameraDialog } from './CameraDialog';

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

export function CameraButton(): JSX.Element {
  const [open, setOpen] = createSignal(false);
  return (
    <>
      <PanelHeaderButton label="Camera" onClick={() => setOpen(true)}>
        <CameraIcon />
      </PanelHeaderButton>
      <CameraDialog open={open()} onClose={() => setOpen(false)} />
    </>
  );
}
