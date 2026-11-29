import type { JSX } from 'solid-js';
import styles from './Icon.module.css';

export function Icon(props: JSX.SvgSVGAttributes<SVGSVGElement>): JSX.Element {
  return (
    <svg
      viewBox="0 0 16 16"
      class={styles.icon}
      fill="none"
      stroke="currentColor"
      stroke-width="1.5"
      aria-hidden="true"
      {...props}
    />
  );
}
