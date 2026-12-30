import { describe, expect, it, vi } from 'vitest';
import type { Pilot } from './command.ts';
import { Duel, pickEnemyColor, pickShipColors } from './duel.ts';
import { NavyShip, WhiteShip } from './ship.ts';
import { createRandom } from './testing.ts';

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

  // An AI moves on every time it is asked, so a second question would discard its decision.
  it('asks each pilot once per tick', () => {
    const ships = { ship: new WhiteShip(false), enemy: new NavyShip(true) };
    const pilots = {
      ship: { nextCommand: vi.fn(() => null) },
      enemy: { nextCommand: vi.fn(() => null) },
    };
    new Duel(ships, pilots).tick();
    expect(pilots.ship.nextCommand).toHaveBeenCalledTimes(1);
    expect(pilots.enemy.nextCommand).toHaveBeenCalledTimes(1);
  });
});

describe('pickShipColors', () => {
  it('picks two different ships and gives every ship a fair share', () => {
    const random = createRandom(1);
    const count = new Map<string, number>();
    for (let i = 0; i < 1000; i += 1) {
      const { ship, enemy } = pickShipColors(random);
      expect(ship).not.toBe(enemy);
      for (const color of [ship, enemy]) count.set(color, (count.get(color) ?? 0) + 1);
    }
    expect(count.size).toBe(4);
    for (const times of count.values()) expect(Math.abs(times - 500)).toBeLessThan(75);
  });
});

it('picks any of the other three ships as the enemy', () => {
  const random = createRandom(1);
  const enemies = Array.from({ length: 100 }, () => pickEnemyColor(random, 'olive'));
  expect([...new Set(enemies)].sort()).toEqual(['navy', 'red', 'white']);
});
