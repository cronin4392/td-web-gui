import { Show, type JSX } from 'solid-js';
import { Icon } from './Icon';

export function EyeIcon(props: { open: boolean }): JSX.Element {
  return (
    <Icon stroke-linecap="round" stroke-linejoin="round">
      <path d="M1.75 8S4.25 3.25 8 3.25 14.25 8 14.25 8 11.75 12.75 8 12.75 1.75 8 1.75 8Z" />
      <circle cx="8" cy="8" r="2.25" />
      <Show when={!props.open}>
        <path d="M1.75 14.25l12.5-12.5" />
      </Show>
    </Icon>
  );
}
