import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { RateLimiter } from './rate-limiter.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('allows a burst, and then one use per interval', () => {
  const limiter = new RateLimiter(100, 3);
  const use = (times: number) => Array.from({ length: times }, () => limiter.use());
  expect(use(4)).toEqual([true, true, true, false]);
  vi.advanceTimersByTime(100);
  expect(use(2)).toEqual([true, false]);
  vi.advanceTimersByTime(10_000);
  expect(use(4)).toEqual([true, true, true, false]);
});
