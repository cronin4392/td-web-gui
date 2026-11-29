import { createSignal, onCleanup, type JSX } from 'solid-js';
import styles from './Clock.module.css';

const FORMAT = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export function Clock(): JSX.Element {
  const [now, setNow] = createSignal(new Date());
  const timer = setInterval(() => setNow(new Date()), 1000);
  onCleanup(() => clearInterval(timer));
  return (
    <time class={styles.clock} dateTime={now().toISOString()}>
      {FORMAT.format(now())}
    </time>
  );
}
