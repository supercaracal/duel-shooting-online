import { describe, expect, it } from 'vitest';
import { rankOf, rateDuel } from './rating.ts';
import { NavyShip, WhiteShip } from './ship.ts';

const createShips = (
  own: { hitPoint: number; shotCount: number },
  other: { hitPoint: number; shotCount: number },
) => ({
  ship: Object.assign(new WhiteShip(false), own),
  enemy: Object.assign(new NavyShip(true), other),
});

describe('rateDuel', () => {
  it.each([
    // 100 * 0.2 + 40 * 0.9 = 56, plus the points for the win.
    { outcome: 'win', seconds: 30, score: 96, rank: 'A' },
    { outcome: 'win', seconds: 60, score: 86, rank: 'B' },
    { outcome: 'win', seconds: 120, score: 66, rank: 'C' },
    { outcome: 'win', seconds: 600, score: 66, rank: 'C' },
  ] as const)('gives $score for a win in $seconds seconds', ({ outcome, seconds, ...expected }) => {
    const { ship, enemy } = createShips(
      { hitPoint: 50, shotCount: 500 },
      { hitPoint: 0, shotCount: 500 },
    );
    const rating = rateDuel(outcome, ship, enemy, seconds);
    expect(rating).toMatchObject(expected);
    expect(rating.accuracy).toBeCloseTo(0.2);
    expect(rating.evasion).toBeCloseTo(0.9);
  });

  it('ignores the time of a loss', () => {
    const { ship, enemy } = createShips(
      { hitPoint: 0, shotCount: 500 },
      { hitPoint: 50, shotCount: 500 },
    );
    // 100 * 0.1 + 40 * 0.8
    expect(rateDuel('lose', ship, enemy, 10)).toMatchObject({ score: 42, rank: 'E' });
    expect(rateDuel('lose', ship, enemy, 100)).toMatchObject({ score: 42, rank: 'E' });
  });

  it('never exceeds 100', () => {
    const { ship, enemy } = createShips(
      { hitPoint: 100, shotCount: 100 },
      { hitPoint: 0, shotCount: 100 },
    );
    expect(rateDuel('win', ship, enemy, 20).score).toBe(100);
  });

  it('tells how many shots each ship fired', () => {
    const { ship, enemy } = createShips(
      { hitPoint: 50, shotCount: 400 },
      { hitPoint: 0, shotCount: 600 },
    );
    expect(rateDuel('win', ship, enemy, 60).shots).toEqual({ ship: 400, enemy: 600 });
  });

  it('copes with ships that never fired', () => {
    const { ship, enemy } = createShips(
      { hitPoint: 100, shotCount: 0 },
      { hitPoint: 100, shotCount: 0 },
    );
    expect(rateDuel('lose', ship, enemy, 60)).toMatchObject({ accuracy: 0, evasion: 1 });
  });
});

it.each([
  [100, 'A'],
  [90, 'A'],
  [89, 'B'],
  [75, 'B'],
  [74, 'C'],
  [60, 'C'],
  [59, 'D'],
  [45, 'D'],
  [44, 'E'],
  [0, 'E'],
] as const)('ranks a score of %i as %s', (score, rank) => {
  expect(rankOf(score)).toBe(rank);
});
