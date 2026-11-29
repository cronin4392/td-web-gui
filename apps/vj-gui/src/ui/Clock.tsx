import { createSignal, onCleanup, type JSX } from 'solid-js';
import styles from './Clock.module.css';

const FORMAT = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export function Clock(): JSX.Element {
  const [now, setNow] = createSignal(new Date());
  let timer: ReturnType<typeof setTimeout>;
  const tick = () => {
    setNow(new Date());
    timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
  };
  tick();
  onCleanup(() => clearTimeout(timer));
  return (
    <time class={styles.clock} dateTime={now().toISOString()}>
      {FORMAT.format(now())}
    </time>
  );
}
