import { describe, expect, it } from 'vitest';
import { fitScale } from './field.ts';

describe('fitScale', () => {
  it.each([
    { name: 'same size', width: 720, height: 480, expected: 1 },
    { name: 'limited by width', width: 360, height: 800, expected: 0.5 },
    { name: 'limited by height', width: 2000, height: 960, expected: 2 },
    { name: 'no room', width: -10, height: 480, expected: 0 },
  ])('$name', ({ width, height, expected }) => {
    expect(fitScale(width, height)).toBe(expected);
  });
});
