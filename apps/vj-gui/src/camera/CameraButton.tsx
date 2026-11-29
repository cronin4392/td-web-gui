import { createSignal, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import { CameraDialog } from './CameraDialog';
import { Icon } from '@/ui/Icon';

function CameraIcon(): JSX.Element {
  return (
    <Icon stroke-linejoin="round">
      <rect x="1.5" y="4.5" width="9" height="7" />
      <path d="M10.5 7.5l4-2v5l-4-2z" />
    </Icon>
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
