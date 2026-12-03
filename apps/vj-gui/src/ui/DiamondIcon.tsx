import type { JSX } from 'solid-js';
import { Icon } from './Icon';

export function DiamondIcon(): JSX.Element {
  return (
    <Icon stroke-linejoin="miter" stroke-width="1">
      <path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" />
    </Icon>
  );
}
