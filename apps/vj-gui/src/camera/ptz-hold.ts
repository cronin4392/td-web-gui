import type { PtzDirection, PtzRequest } from '@domain/camera/camera';

/**
 * The camera follows its latest `start` and any `stop` halts everything, so
 * holding two arrows means re-sending the one still held when the other lets go.
 */
export function createPtzHold(send: (request: PtzRequest) => void): {
  press: (direction: PtzDirection) => void;
  release: (direction: PtzDirection) => void;
  releaseAll: () => void;
  held: () => PtzDirection[];
} {
  const held: PtzDirection[] = [];
  return {
    press(direction) {
      if (held.includes(direction)) return;
      held.push(direction);
      send({ direction, action: 'start' });
    },
    release(direction) {
      const at = held.indexOf(direction);
      if (at < 0) return;
      held.splice(at, 1);
      send({ direction, action: 'stop' });
      const still = held.at(-1);
      if (still) send({ direction: still, action: 'start' });
    },
    releaseAll() {
      const last = held.at(-1);
      held.length = 0;
      if (last) send({ direction: last, action: 'stop' });
    },
    held: () => [...held],
  };
}
