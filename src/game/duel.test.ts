import { describe, expect, it, vi } from 'vitest';
import type { Pilot } from './command.ts';
import { Duel, pickShipColors } from './duel.ts';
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
    const pilots = { ship: { nextCommand: vi.fn(() => null) }, enemy: { nextCommand: vi.fn(() => null) } };
    new Duel(ships, pilots).tick();
    expect(pilots.ship.nextCommand).toHaveBeenCalledTimes(1);
    expect(pilots.enemy.nextCommand).toHaveBeenCalledTimes(1);
  });
});

describe('pickShipColors', () => {
  const pickMany = (isDemo: boolean) => {
    const random = createRandom(1);
    return Array.from({ length: 1000 }, () => pickShipColors(random, { isDemo }));
  };

  it('picks two different ships', () => {
    for (const { ship, enemy } of [...pickMany(false), ...pickMany(true)]) {
      expect(ship).not.toBe(enemy);
    }
  });

  it('shows the hidden ship in half of the demo duels, but never to a player', () => {
    const count = (isDemo: boolean) =>
      pickMany(isDemo).filter(({ ship, enemy }) => ship === 'olive' || enemy === 'olive').length;
    expect(count(false)).toBe(0);
    expect(count(true)).toBeGreaterThan(450);
    expect(count(true)).toBeLessThan(550);
  });
});
