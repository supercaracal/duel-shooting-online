import { expect, it } from 'vitest';
import { TickCounter } from './loop.ts';

it.each([60, 120, 144])('runs at the same speed at %i Hz', (hz) => {
  const counter = new TickCounter();
  let ticks = 0;
  for (let i = 0; i < hz * 16; i += 1) ticks += counter.advance(1000 / hz);
  expect(Math.abs(ticks - 1000)).toBeLessThanOrEqual(1);
});

it('does not fast-forward after a long pause', () => {
  expect(new TickCounter().advance(60_000)).toBe(15);
});
