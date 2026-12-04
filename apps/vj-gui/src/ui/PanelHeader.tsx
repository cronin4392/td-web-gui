import { Show, children, type JSX } from 'solid-js';
import styles from './PanelHeader.module.css';

export function PanelHeader(props: {
  title: string;
  heading?: JSX.Element;
  class?: string;
  children?: JSX.Element;
}): JSX.Element {
  const heading = children(() => props.heading);
  return (
    <header class={[styles.header, props.class].filter(Boolean).join(' ')}>
      <Show when={heading()} fallback={<h2 class={styles.title}>{props.title}</h2>}>
        <h2 class="u-sr-only">{props.title}</h2>
        {heading()}
      </Show>
      <Show when={props.children}>
        <div class={styles.actions}>{props.children}</div>
      </Show>
    </header>
  );
}

export function PanelHeaderButton(props: {
  label: string;
  title?: string;
  pressed?: boolean;
  disabled?: boolean;
  wide?: boolean;
  class?: string;
  onClick: (event: MouseEvent & { currentTarget: HTMLButtonElement }) => void;
  children: JSX.Element;
}): JSX.Element {
  return (
    <button
      type="button"
      class={[styles.button, props.wide && styles.wide, props.class].filter(Boolean).join(' ')}
      aria-label={props.label}
      aria-pressed={props.pressed}
      title={props.title ?? props.label}
      disabled={props.disabled}
      onClick={(event) => props.onClick(event)}
    >
      <span class={styles.label}>{props.children}</span>
    </button>
  );
}
