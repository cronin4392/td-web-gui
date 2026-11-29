import type { UsageScores } from './usage';

export const PLAY_GAP_MS = 10_000;
export const MIN_PLAY_MS = 3_000;
export const MIN_SCHEME_PLAY_MS = 10_000;
export const HALF_LIFE_SHOWS = 5;

export interface Play {
  key: string;
  /** Counted in Shows, not days: the newest Show is 0. */
  showsAgo: number;
  /** Time on only — the gaps a Play was joined across are not in it. */
  onMs: number;
}

// Linear in time on, so a score never depends on where its Plays happen to be split.
export function playValue(onMs: number): number {
  return onMs / 60_000;
}

export function playWeight(play: Play, halfLifeShows = HALF_LIFE_SHOWS): number {
  return playValue(play.onMs) * 0.5 ** (play.showsAgo / halfLifeShows);
}

export function usageScores(
  plays: readonly Play[],
  options: { minMs: number; halfLifeShows?: number },
): UsageScores {
  // A Map, then own properties: an entry named `constructor` must not read `Object.prototype`.
  const scores = new Map<string, number>();
  for (const play of plays) {
    if (play.onMs < options.minMs) continue;
    scores.set(play.key, (scores.get(play.key) ?? 0) + playWeight(play, options.halfLifeShows));
  }
  return Object.fromEntries(scores);
}

// Stable, so entries that tie — every unplayed one among them — keep the order they arrived in.
export function sortByUsage<T>(
  items: readonly T[],
  scores: UsageScores,
  keyOf: (item: T) => string,
): T[] {
  const scoreOf = (item: T): number => {
    const key = keyOf(item);
    return Object.hasOwn(scores, key) ? (scores[key] ?? 0) : 0;
  };
  return [...items].sort((a, b) => scoreOf(b) - scoreOf(a));
}
