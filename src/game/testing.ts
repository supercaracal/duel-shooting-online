import type { Random } from './random.ts';

/** For tests only. A small seeded generator, so that a failure can be reproduced. */
export function createRandom(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}
