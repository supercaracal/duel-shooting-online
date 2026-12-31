import type { Outcome } from './duel.ts';
import { Ship } from './ship.ts';

const RANKS = [
  { rank: 'A', minScore: 90 },
  { rank: 'B', minScore: 75 },
  { rank: 'C', minScore: 60 },
  { rank: 'D', minScore: 45 },
] as const;

export type Rank = (typeof RANKS)[number]['rank'] | 'E';

export interface Rating {
  /** From 0 to 100. */
  score: number;
  rank: Rank;
  /** Share of the shots of the ship that hit the enemy. Those stopped by a barrier do not count. */
  accuracy: number;
  /** Share of the shots of the enemy that did not hit the ship. */
  evasion: number;
  /** Bullets that each ship fired. */
  shots: { ship: number; enemy: number };
}

export function rankOf(score: number): Rank {
  return RANKS.find(({ minScore }) => score >= minScore)?.rank ?? 'E';
}

/** Every hit takes one hit point, so the hits do not have to be counted. */
const hitsOn = ({ hitPoint }: Ship): number => Ship.MAX_HIT_POINT - hitPoint;

/** The faster the win, the more points. A loss earns none, however long it took. */
const pointsFor = (outcome: Outcome, seconds: number): number =>
  outcome === 'win' ? Math.max(10, 50 - seconds / 3) : 0;

/** Rates how the ship did against the enemy in a finished duel. */
export function rateDuel(outcome: Outcome, ship: Ship, enemy: Ship, seconds: number): Rating {
  const accuracy = ship.shotCount === 0 ? 0 : hitsOn(enemy) / ship.shotCount;
  const evasion = enemy.shotCount === 0 ? 1 : 1 - hitsOn(ship) / enemy.shotCount;
  const points = 100 * accuracy + 40 * evasion + pointsFor(outcome, seconds);
  // Rounded first, so that the rank always matches the score on the screen.
  const score = Math.min(100, Math.round(points));
  const shots = { ship: ship.shotCount, enemy: enemy.shotCount };
  return { score, rank: rankOf(score), accuracy, evasion, shots };
}
