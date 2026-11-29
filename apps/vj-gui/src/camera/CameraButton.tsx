import { createSignal, type JSX } from 'solid-js';
import { PanelHeaderButton } from '@/ui/PanelHeader';
import { CameraDialog } from './CameraDialog';
import { Icon } from '@/ui/Icon';

function CameraIcon(): JSX.Element {
  return (
    <Icon stroke-linejoin="round">
      <rect x="1.75" y="3.5" width="8.75" height="9" />
      <path d="M10.5 7l3.75-2.25v6.5L10.5 9z" />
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
