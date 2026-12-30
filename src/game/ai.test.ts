import { describe, expect, it } from 'vitest';
import { DefensiveRedAI, createAI } from './ai.ts';
import { LinearBullet } from './bullet.ts';
import type { Command } from './command.ts';
import { Duel, type Outcome } from './duel.ts';
import { FIELD_WIDTH } from './field.ts';
import { OliveShip, RedShip, SHIP_WIDTH, Ship, type ShipColor, createShip } from './ship.ts';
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
    // Two red ships often need about as long as MAX_TICKS.
    for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) duel.tick();
    if (duel.outcome === 'win') wins += 1;
  }
  expect(wins / duels).toBeGreaterThan(0.35);
  expect(wins / duels).toBeLessThan(0.65);
});

describe.each(['white', 'olive'] as const)('navy AI against the big attack of %s', (color) => {
  it('gets out before it takes most of the bullets', () => {
    let worst = 0;
    for (let seed = 1; seed <= 100; seed += 1) {
      const random = createRandom(seed);
      const ship = createShip(color, false);
      const enemy = createShip('navy', true);
      const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
      const duel = new Duel({ ship, enemy }, pilots);
      let before: number | null = null;
      for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) {
        duel.tick();
        const isUnderBigAttack = ship.bullets.some(
          (bullet) => bullet instanceof LinearBullet && bullet.isFast,
        );
        before = isUnderBigAttack ? (before ?? enemy.hitPoint) : null;
        if (before !== null) worst = Math.max(worst, before - enemy.hitPoint);
      }
    }
    expect(worst).toBeGreaterThan(0);
    expect(worst).toBeLessThanOrEqual(20);
  });
});

/** Checks that the first AI wins more than half of the duels, and returns its win rate. */
function expectAhead(color: ShipColor, enemyColor: ShipColor) {
  const duels = 200;
  let wins = 0;
  for (let seed = 1; seed <= duels; seed += 1) {
    const random = createRandom(seed);
    const ship = createShip(color, false);
    const enemy = createShip(enemyColor, true);
    const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
    const duel = new Duel({ ship, enemy }, pilots);
    for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) duel.tick();
    if (duel.outcome === 'win') wins += 1;
  }
  expect(wins / duels).toBeGreaterThan(0.5);
  return wins / duels;
}

it('keeps the white AI ahead of the navy one', () => {
  expectAhead('white', 'navy');
});

it('keeps the navy AI ahead of the red one', () => {
  expectAhead('navy', 'red');
});

it('keeps the red AI ahead of the white one, but not by far', () => {
  const winRate = expectAhead('red', 'white');
  expect(winRate).toBeLessThan(0.75);
});

it.each(['white', 'red', 'navy'] as const)(
  'keeps the olive AI and the %s one close, and the barrier in use to the end',
  (color) => {
    const duels = 100;
    let wins = 0;
    let lateTicks = 0;
    let lateBarrierTicks = 0;
    for (let seed = 1; seed <= duels; seed += 1) {
      const random = createRandom(seed);
      const ship = new OliveShip(false);
      const enemy = createShip(color, true);
      const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
      const duel = new Duel({ ship, enemy }, pilots);
      const history: boolean[] = [];
      for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) {
        duel.tick();
        history.push(ship.barrier.isActive);
      }
      if (duel.outcome === 'win') wins += 1;
      const late = history.slice(history.length / 2);
      lateTicks += late.length;
      lateBarrierTicks += late.filter(Boolean).length;
    }
    expect(wins / duels).toBeGreaterThan(0.2);
    expect(wins / duels).toBeLessThan(0.8);
    expect(lateBarrierTicks / lateTicks).toBeGreaterThan(0.08);
  },
);

describe('white AI', () => {
  /** The first command with the red ship far away and its drones with the given ammo. */
  function react(droneAmmo: number) {
    const ship = createShip('white', false);
    const enemy = new RedShip(true);
    // The center of an area, so that there is no need to line up first.
    ship.left = 682;
    enemy.left = 50;
    enemy.droneAmmo = droneAmmo;
    return createAI(ship, enemy, createRandom(1)).nextCommand();
  }

  it('stays away from the red ship while its drones can attack', () => {
    expect(react(RedShip.MAX_DRONE_AMMO)).toBe('drone');
    expect(react(1)).toBe('drone');
  });

  it('approaches it while the drones reload', () => {
    expect(react(0)).toBe('stepLeft');
  });
});

describe('navy AI', () => {
  /** The first command with the red ship far away and its drones in the given state. */
  function react(droneCooldown: number) {
    const ship = createShip('navy', false);
    const enemy = new RedShip(true);
    // The center of an area, so that there is no need to line up first.
    ship.left = 682;
    enemy.left = 50;
    enemy.droneCooldown = droneCooldown;
    return createAI(ship, enemy, createRandom(1)).nextCommand();
  }

  it('stays away from the red ship while its drones reload', () => {
    expect(react(RedShip.DRONE_COOLDOWN)).toMatch(/^attack/);
  });

  it('approaches it before the drones are back, and while they are ready', () => {
    expect(react(30)).toBe('stepLeft');
    expect(react(0)).toBe('stepLeft');
  });
});

describe('olive AI', () => {
  it.each(['white', 'red', 'navy'] as const)('keeps moving behind the barrier against %s', (color) => {
    let guardTicks = 0;
    let stillTicks = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      const random = createRandom(seed);
      const ship = new OliveShip(false);
      const enemy = createShip(color, true);
      const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
      const duel = new Duel({ ship, enemy }, pilots);
      for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) {
        const { left } = ship;
        duel.tick();
        if (!ship.isGuarding) continue;
        guardTicks += 1;
        if (ship.left === left) stillTicks += 1;
      }
    }
    expect(guardTicks).toBeGreaterThan(0);
    expect(stillTicks / guardTicks).toBeLessThan(0.5);
  });

  /** The first command with one bullet of a white ship on its way to the given left. */
  function react(bulletTop: number, bulletLeft: number, prepare?: (ship: OliveShip) => void) {
    const ship = new OliveShip(false);
    const enemy = createShip('white', true);
    ship.left = 340;
    enemy.left = 340;
    prepare?.(ship);
    enemy.bullets.push(new LinearBullet(bulletTop, bulletLeft, true));
    return createAI(ship, enemy, createRandom(1)).nextCommand();
  }

  it('steps out of the way of a bullet while there is time', () => {
    expect(react(200, 370)).toMatch(/^step/);
  });

  it('raises the barrier when it is too late to dodge', () => {
    expect(react(380, 370)).toBe('barrier');
  });

  it('does not call back drones that are on the attack', () => {
    const launch = (ship: OliveShip) => {
      for (const drone of ship.drones) drone.attack();
    };
    expect(react(380, 370, launch)).not.toBe('barrier');
  });
});

describe('defensive red ship', () => {
  /** Runs a duel against it and returns the outcome and every command it gave. */
  function train(color: ShipColor, seed: number, attacks: boolean) {
    const random = createRandom(seed);
    const ship = createShip(color, false);
    const enemy = new RedShip(true);
    const ai = new DefensiveRedAI(enemy, ship, random);
    const commands = new Set<Command>();
    const nextCommand = () => {
      const command = ai.nextCommand();
      if (command) commands.add(command);
      return command;
    };
    const pilot = attacks ? createAI(ship, enemy, random) : { nextCommand: () => null };
    const duel = new Duel({ ship, enemy }, { ship: pilot, enemy: { nextCommand } });
    for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) duel.tick();
    return { outcome: duel.outcome, hitPoint: ship.hitPoint, commands };
  }

  it.each(['white', 'red', 'navy', 'olive'] as const)('only defends itself and can be beaten by %s', (color) => {
    for (let seed = 1; seed <= 5; seed += 1) {
      const { outcome, hitPoint, commands } = train(color, seed, true);
      expect(outcome).toBe('win');
      expect(hitPoint).toBe(Ship.MAX_HIT_POINT);
      expect([...commands].sort()).toEqual(['avoid', 'barrier', 'stepLeft', 'stepRight', 'wait']);
    }
  });

  it('saves the barrier and the dodge until it is under fire', () => {
    const { outcome, commands } = train('white', 1, false);
    expect(outcome).toBeNull();
    expect(commands).not.toContain('barrier');
    expect(commands).not.toContain('avoid');
  });
});
