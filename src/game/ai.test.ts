import { describe, expect, it } from 'vitest';
import { createAI } from './ai.ts';
import type { Command } from './command.ts';
import { Duel, type Outcome } from './duel.ts';
import { FIELD_WIDTH } from './field.ts';
import { SHIP_WIDTH, type Ship, type ShipColor, createShip } from './ship.ts';
import { createRandom } from './testing.ts';

const MAX_TICKS = 10_000;
const DUELS = 20;

/** Plays seeded duels against the AI and counts how they end. */
function play(color: ShipColor, enemyColor: ShipColor, next: (ship: Ship) => Command | null) {
  const count: Record<Outcome, number> = { win: 0, lose: 0 };
  for (let seed = 1; seed <= DUELS; seed += 1) {
    const ship = createShip(color, false);
    const enemy = createShip(enemyColor, true);
    const pilots = {
      ship: { nextCommand: () => next(ship) },
      enemy: createAI(enemy, ship, createRandom(seed)),
    };
    const duel = new Duel({ ship, enemy }, pilots);
    for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) duel.tick();
    if (duel.outcome) count[duel.outcome] += 1;
  }
  return count;
}

describe.each([
  ['white', 'red'],
  ['white', 'navy'],
  ['red', 'white'],
  ['red', 'navy'],
  ['navy', 'white'],
  ['navy', 'red'],
] as const)('%s player against the %s AI', (color, enemyColor) => {
  it('does not usually win by firing without moving', () => {
    expect(play(color, enemyColor, () => 'attack').win).toBeLessThanOrEqual(DUELS * 0.7);
  });

  it('cannot stay safe just by moving back and forth', () => {
    const { lose } = play(color, enemyColor, ({ left }) => {
      if (left <= 0) return 'stepRight';
      return left >= FIELD_WIDTH - SHIP_WIDTH ? 'stepLeft' : null;
    });
    expect(lose).toBeGreaterThanOrEqual(DUELS * 0.6);
  });
});

it.each(['white', 'red', 'navy', 'olive'] as const)('gives neither side of two %s AIs an advantage', (color) => {
  const duels = 100;
  let wins = 0;
  for (let seed = 1; seed <= duels; seed += 1) {
    const random = createRandom(seed);
    const ship = createShip(color, false);
    const enemy = createShip(color, true);
    const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
    const duel = new Duel({ ship, enemy }, pilots);
    // Two Red Comets often need about as long as MAX_TICKS.
    for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) duel.tick();
    if (duel.outcome === 'win') wins += 1;
  }
  expect(wins / duels).toBeGreaterThan(0.35);
  expect(wins / duels).toBeLessThan(0.65);
});
