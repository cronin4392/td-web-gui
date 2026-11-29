import { render } from 'solid-js/web';
import { afterEach, expect, it, vi } from 'vitest';
import { Clock } from './Clock';

let dispose: (() => void) | undefined;

afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.useRealTimers();
});

function mount(): HTMLTimeElement {
  const host = document.createElement('div');
  dispose = render(() => <Clock />, host);
  return host.querySelector('time')!;
}

it('waits for the minute before updating', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 1, 9, 41, 50));
  const time = mount();
  const mounted = time.dateTime;

  vi.advanceTimersByTime(9_999);
  expect(time.dateTime).toBe(mounted);

  vi.advanceTimersByTime(1);
  expect(new Date(time.dateTime).getMinutes()).toBe(42);
});

it('stops ticking once unmounted', () => {
  vi.useFakeTimers();
  mount();
  dispose?.();
  dispose = undefined;
  expect(vi.getTimerCount()).toBe(0);
});
