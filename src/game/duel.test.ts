import { describe, expect, it } from 'vitest';
import type { Pilot } from './command.ts';
import { Duel, pickShipColors } from './duel.ts';
import { NavyShip, WhiteShip } from './ship.ts';

const idle: Pilot = { nextCommand: () => null };

describe('Duel', () => {
  it.each([
    { ship: 100, enemy: 100, outcome: null },
    { ship: 100, enemy: 0, outcome: 'win' },
    { ship: 0, enemy: 100, outcome: 'lose' },
    { ship: 0, enemy: 0, outcome: 'lose' },
  ])('$ship vs $enemy is $outcome', ({ ship, enemy, outcome }) => {
    const ships = { ship: new WhiteShip(false), enemy: new NavyShip(true) };
    ships.ship.hitPoint = ship;
    ships.enemy.hitPoint = enemy;
    expect(new Duel(ships, { ship: idle, enemy: idle }).outcome).toBe(outcome);
  });
});

it('picks two different ships', () => {
  const values = [0, 0, 0, 0.01];
  expect(pickShipColors(() => values.shift() ?? 0)).toEqual({ ship: 'white', enemy: 'red' });
});
