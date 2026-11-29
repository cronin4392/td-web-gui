import { createResource, createSignal, type Accessor } from 'solid-js';
import { sortByUsage } from '@domain/usage/score';
import type { UsageKind } from '@domain/usage/usage';
import { fetchScores } from './usage-api';

export interface UsageSort {
  byUsage: Accessor<boolean>;
  toggle: () => void;
  sorted: <T>(items: readonly T[], keyOf: (item: T) => string) => readonly T[];
}

// Keyed on the mode, so scores load only once it is on and reload each time it comes back on: a Show in progress shows up.
export function createUsageSort(kind: UsageKind): UsageSort {
  const [byUsage, setByUsage] = createSignal(false);
  const [scores] = createResource(byUsage, () => fetchScores(kind), { initialValue: {} });

  return {
    byUsage,
    toggle: () => setByUsage((on) => !on),
    sorted: (items, keyOf) => (byUsage() ? sortByUsage(items, scores(), keyOf) : items),
  };
}
