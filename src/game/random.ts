/** Same contract as Math.random. Injected so that tests can replay a duel. */
export type Random = () => number;

const percent = (random: Random): number => Math.floor(random() * 100);

export function pick<T>(random: Random, items: readonly [T, T, T]): T {
  return items[(percent(random) % 3) as 0 | 1 | 2];
}

export function randomBelow(random: Random, max: number): number {
  return percent(random) % max;
}

/** True roughly once in every n calls. */
export function oneIn(random: Random, n: number): boolean {
  return percent(random) % n === 0;
}
