import { describe, expect, it } from 'vitest';
import { DefensiveRedAI, createAI } from './ai.ts';
import { LinearBullet } from './bullet.ts';
import type { Command, Pilot } from './command.ts';
import { SliderDrone } from './drone.ts';
import { Duel, type Outcome } from './duel.ts';
import { FIELD_WIDTH } from './field.ts';
import type { Random } from './random.ts';
import {
  NavyShip,
  OliveShip,
  RedShip,
  SHIP_WIDTH,
  Ship,
  type ShipColor,
  WhiteShip,
  createShip,
} from './ship.ts';
import { createRandom } from './testing.ts';

const MAX_TICKS = 10_000;
const DUELS = 20;
const COLORS = ['white', 'red', 'navy', 'olive'] as const;

type AnyShip = ReturnType<typeof createShip>;

/**
 * The first number of a small seed is close to zero, which would let the AI that asks first think
 * sooner than the other one in every duel.
 */
const seeded = (seed: number): Random => createRandom(seed * 7919);

/**
 * Makes an AI notice every bullet. It also makes it head for the left edge, and it never finds
 * another place to go once it is there, so this is only for a ship that does not get that far.
 */
const sharp: Random = () => 0;

/** Makes an AI notice no bullet. The same goes for the right edge. */
const blind: Random = () => 0.999;

/** Makes an AI miss a bullet at first, and notice it at the last moment. */
function late(): Random {
  // For how long it waits, where it heads for, the first look at the bullet, and the second one.
  const numbers = [0.5, 0, 0.5, 0];
  return () => numbers.shift() ?? 0.999;
}

/** A duel between two AIs. */
function createDuel(color: ShipColor, enemyColor: ShipColor, seed: number) {
  const random = seeded(seed);
  const ship = createShip(color, false);
  const enemy = createShip(enemyColor, true);
  const pilots = { ship: createAI(ship, enemy, random), enemy: createAI(enemy, ship, random) };
  return { ship, enemy, duel: new Duel({ ship, enemy }, pilots) };
}

/** The share of the duels between two AIs that the first one wins. */
function winRate(color: ShipColor, enemyColor: ShipColor, duels: number) {
  let wins = 0;
  for (let seed = 1; seed <= duels; seed += 1) {
    const { duel } = createDuel(color, enemyColor, seed);
    for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) duel.tick();
    if (duel.outcome === 'win') wins += 1;
  }
  return wins / duels;
}

/** Plays seeded duels against the AI and counts how they end. */
function play(color: ShipColor, enemyColor: ShipColor, next: (ship: Ship) => Command | null) {
  const count: Record<Outcome, number> = { win: 0, lose: 0 };
  for (let seed = 1; seed <= DUELS; seed += 1) {
    const ship = createShip(color, false);
    const enemy = createShip(enemyColor, true);
    const pilots = {
      ship: { nextCommand: () => next(ship) },
      enemy: createAI(enemy, ship, seeded(seed)),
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
  // The navy ship hits from its corner, where the drones of the red AI do not reach, and the red
  // ship alone does not have the firepower to make up for that.
  const isOutOfReach = color === 'navy' && enemyColor === 'red';

  it.skipIf(isOutOfReach)('does not usually win by firing without moving', () => {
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

describe.each(COLORS)('%s AI', (color) => {
  it('gains nothing from the side it is on', () => {
    const rate = winRate(color, color, 100);
    expect(rate).toBeGreaterThan(0.35);
    expect(rate).toBeLessThan(0.65);
  });

  it('keeps crossing the field instead of fighting in one place', () => {
    // Five seconds.
    const window = 312;
    let windows = 0;
    let narrowWindows = 0;
    for (let seed = 1; seed <= DUELS; seed += 1) {
      const { ship, duel } = createDuel(color, color, seed);
      let leftmost = ship.left;
      let rightmost = ship.left;
      for (let tick = 1; tick <= MAX_TICKS && !duel.outcome; tick += 1) {
        duel.tick();
        leftmost = Math.min(leftmost, ship.left);
        rightmost = Math.max(rightmost, ship.left);
        if (tick % window > 0) continue;
        windows += 1;
        if (rightmost - leftmost < FIELD_WIDTH / 3) narrowWindows += 1;
        leftmost = ship.left;
        rightmost = ship.left;
      }
    }
    expect(windows).toBeGreaterThan(DUELS);
    expect(narrowWindows / windows).toBeLessThan(0.05);
  });

  it('does not react faster than a person', () => {
    const random = seeded(1);
    const ship = createShip(color, false);
    const enemy = createShip(color, true);
    const ai = createAI(ship, enemy, random);
    const ticks: number[] = [];
    let tick = 0;
    const nextCommand = () => {
      const command = ai.nextCommand();
      if (command) ticks.push(tick);
      return command;
    };
    const duel = new Duel(
      { ship, enemy },
      { ship: { nextCommand }, enemy: createAI(enemy, ship, random) },
    );
    for (; tick < 3000 && !duel.outcome; tick += 1) duel.tick();
    expect(ticks.length).toBeGreaterThan(100);
    // A decision, the move that goes with it in the next tick, and then nothing until it has
    // thought again.
    const gaps = ticks.slice(2).map((later, index) => later - (ticks[index] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(7);
  });

  it('gets out of the way of a bullet it has noticed', () => {
    const run = (pilot: (ship: AnyShip, enemy: Ship) => Pilot) => {
      const ship = createShip(color, false);
      const enemy = createShip('white', true);
      ship.left = 340;
      enemy.bullets.push(new LinearBullet(200, 370, true));
      const pilots = { ship: pilot(ship, enemy), enemy: { nextCommand: () => null } };
      const duel = new Duel({ ship, enemy }, pilots);
      // The bullet arrives after 20 ticks.
      for (let i = 0; i < 25; i += 1) duel.tick();
      return ship.hitPoint;
    };
    expect(run(() => ({ nextCommand: () => null }))).toBe(Ship.MAX_HIT_POINT - 1);
    expect(run((ship, enemy) => createAI(ship, enemy, sharp))).toBe(Ship.MAX_HIT_POINT);
  });
});

it('keeps the white AI ahead of the navy one', () => {
  expect(winRate('white', 'navy', 200)).toBeGreaterThan(0.5);
});

it('keeps the navy AI ahead of the red one', () => {
  expect(winRate('navy', 'red', 200)).toBeGreaterThan(0.5);
});

it('keeps the red AI ahead of the white one, but not by far', () => {
  const rate = winRate('red', 'white', 200);
  expect(rate).toBeGreaterThan(0.5);
  expect(rate).toBeLessThan(0.75);
});

/** What an AI decides when it thinks for the second time, by when it knows where the enemy goes. */
function decideAgain(ai: Pilot, enemy: Ship, enemyStep = 0): Command | null {
  ai.nextCommand();
  // The move that goes with its first decision.
  ai.nextCommand();
  enemy.left += enemyStep;
  for (let tick = 0; tick < 20; tick += 1) {
    const command = ai.nextCommand();
    if (command) return command;
  }
  return null;
}

describe('white AI', () => {
  /** What it does about an enemy that has just got that far to its right, or stands still there. */
  function react(
    distance: number,
    random: Random,
    {
      isEnemyStill = false,
      prepare,
    }: { isEnemyStill?: boolean; prepare?: (ship: WhiteShip) => void } = {},
  ) {
    const ship = new WhiteShip(false);
    const enemy = createShip('navy', true);
    const enemyStep = isEnemyStill ? 0 : 10;
    ship.left = 300;
    enemy.left = ship.left + distance - enemyStep;
    prepare?.(ship);
    return decideAgain(createAI(ship, enemy, random), enemy, enemyStep);
  }

  const coolDown = (ship: WhiteShip) => {
    ship.heavyCannonCooldown = 100;
  };

  it('sends a drone at an enemy that is far away, and saves the heavy cannon', () => {
    expect(react(380, sharp)).toBe('drone');
    expect(react(380, blind)).toBe('drone');
  });

  it('fires its main gun from far away once all drones are out', () => {
    const launchAll = (ship: WhiteShip) => {
      for (let i = 0; i < WhiteShip.MAX_DRONES; i += 1) ship.drones.push(new SliderDrone(0, 0));
    };
    expect(react(380, sharp, { prepare: launchAll })).toBe('attack');
  });

  it('fires the heavy cannon at a medium distance', () => {
    expect(react(250, sharp)).toBe('heavyCannon');
  });

  it('picks the main gun or a drone by chance while the heavy cannon cools down', () => {
    expect(react(250, sharp, { prepare: coolDown })).toBe('attack');
    expect(react(250, blind, { prepare: coolDown })).toBe('drone');
  });

  it('fires the heavy cannon in front of the enemy, and the main gun while that cools down', () => {
    expect(react(100, sharp)).toBe('heavyCannon');
    expect(react(100, sharp, { prepare: coolDown })).toBe('attack');
  });

  it('saves the heavy cannon until it faces an enemy that stands still, and sends drones', () => {
    expect(react(250, sharp, { isEnemyStill: true })).toBe('drone');
    expect(react(100, sharp, { isEnemyStill: true })).toBe('heavyCannon');
  });
});

describe('navy AI', () => {
  /** What it does about an enemy at the given left that takes the given step. */
  function react(enemyLeft: number, enemyStep: number, random: Random, isEnemy = false) {
    const ship = new NavyShip(isEnemy);
    const enemy = createShip('white', !isEnemy);
    ship.left = 340;
    enemy.left = enemyLeft;
    return decideAgain(createAI(ship, enemy, random), enemy, enemyStep);
  }

  it('takes three shots at once at an enemy that stands still', () => {
    expect(react(100, 0, sharp)).toBe('attack');
  });

  it('takes three shots at once or an aimed one by chance', () => {
    expect(react(100, 10, blind)).toBe('attack');
    expect(react(100, 10, sharp)).toMatch(/^attack\d$/);
  });

  it('aims at where the enemy will be when the shot arrives', () => {
    // The middle of the enemy gets from 155 to 555, and from 635 to 235.
    expect(react(100, 10, sharp)).toBe('attack6');
    expect(react(600, -10, sharp)).toBe('attack3');
  });

  it('expects the enemy to turn back at the edge of the field', () => {
    // The middle of the enemy would get from 655 to 1055, which is as far beyond the edge as 407.
    expect(react(600, 10, sharp)).toBe('attack5');
  });

  it('counts the areas from its own left at the top of the field as well', () => {
    expect(react(100, 10, sharp, true)).toBe('attack3');
  });
});

/** The first command of an AI with one bullet of the enemy on its way to it. */
function reactToBullet<T extends AnyShip>(
  ship: T,
  random: Random,
  bulletTop: number,
  prepare?: (ship: T) => void,
) {
  const enemy = createShip('white', true);
  ship.left = 340;
  enemy.left = 340;
  prepare?.(ship);
  enemy.bullets.push(new LinearBullet(bulletTop, 370, true));
  return createAI(ship, enemy, random).nextCommand();
}

/** Where a bullet is 2 ticks before it hits, 20 ticks before it, and 32 ticks before it. */
const CLOSE = 380;
const DISTANT = 200;
const FAR = 80;

describe('red AI', () => {
  it('raises the barrier against a bullet that it cannot get away from', () => {
    expect(reactToBullet(new RedShip(false), sharp, CLOSE)).toBe('barrier');
  });

  it('only moves out of the way of a bullet while there is time', () => {
    expect(reactToBullet(new RedShip(false), sharp, DISTANT)).toMatch(/^step/);
  });

  it('does nothing about a bullet it has not noticed', () => {
    expect(reactToBullet(new RedShip(false), blind, CLOSE)).toMatch(/^step/);
  });

  it('may notice a bullet at the last moment', () => {
    expect(reactToBullet(new RedShip(false), late(), CLOSE)).toBe('barrier');
  });

  it('dodges while the barrier recovers', () => {
    const breakBarrier = (ship: RedShip) => {
      ship.barrier.isBroken = true;
    };
    expect(reactToBullet(new RedShip(false), sharp, CLOSE, breakBarrier)).toBe('avoid');
  });

  /** A red ship with both drones out, and the first command of its AI. */
  function reactWithDrones(prepare: (ship: RedShip) => void, enemyLeft = 0) {
    const ship = new RedShip(false);
    const enemy = createShip('white', true);
    ship.left = 340;
    enemy.left = enemyLeft;
    for (let i = 0; i < RedShip.MAX_DRONES; i += 1) {
      ship.execute('drone', enemy);
      ship.reload = 0;
    }
    prepare(ship);
    return createAI(ship, enemy, sharp).nextCommand();
  }

  const raise = (ship: RedShip) => {
    ship.barrier.raise();
  };
  const useUp = (ship: RedShip) => {
    ship.droneAmmo = 0;
  };

  it('puts one drone on each side of the field', () => {
    const ship = new RedShip(false);
    const enemy = createShip('white', true);
    const pilots = { ship: createAI(ship, enemy, seeded(1)), enemy: { nextCommand: () => null } };
    const duel = new Duel({ ship, enemy }, pilots);
    for (let i = 0; i < 200; i += 1) duel.tick();
    const centers = ship.drones.map(({ centerLeft }) => centerLeft + 15).sort((a, b) => a - b);
    expect(centers).toHaveLength(RedShip.MAX_DRONES);
    expect(centers[0]).toBeGreaterThan(FIELD_WIDTH / 8);
    expect(centers[0]).toBeLessThan(FIELD_WIDTH / 2);
    expect(centers[1]).toBeGreaterThan(FIELD_WIDTH / 2);
    expect(centers[1]).toBeLessThan((FIELD_WIDTH * 7) / 8);
  });

  it('attacks with its drones from behind the barrier', () => {
    expect(reactWithDrones(() => undefined)).toBe('drone');
    expect(reactWithDrones(raise)).toBe('drone');
  });

  it('puts the barrier away once the drones are out of ammo and nothing comes at it', () => {
    expect(
      reactWithDrones((ship) => {
        raise(ship);
        useUp(ship);
      }),
    ).toBe('barrier');
  });

  it('fires its main gun while the drones reload, but only in front of the enemy', () => {
    expect(reactWithDrones(useUp, 340)).toBe('attack');
    expect(reactWithDrones(useUp, 0)).toMatch(/^step/);
  });
});

describe('olive AI', () => {
  it.each(['white', 'red', 'navy'] as const)(
    'beats %s, with its barrier in use to the end',
    (color) => {
      const duels = 100;
      let wins = 0;
      let lateTicks = 0;
      let lateBarrierTicks = 0;
      for (let seed = 1; seed <= duels; seed += 1) {
        const { ship, duel } = createDuel('olive', color, seed);
        const history: boolean[] = [];
        for (let i = 0; i < MAX_TICKS * 3 && !duel.outcome; i += 1) {
          duel.tick();
          history.push((ship as OliveShip).barrier.isActive);
        }
        if (duel.outcome === 'win') wins += 1;
        const lateHistory = history.slice(history.length / 2);
        lateTicks += lateHistory.length;
        lateBarrierTicks += lateHistory.filter(Boolean).length;
      }
      expect(wins / duels).toBeGreaterThan(0.8);
      expect(lateBarrierTicks / lateTicks).toBeGreaterThan(0.05);
    },
  );

  it.each(['white', 'red', 'navy'] as const)(
    'keeps moving behind the barrier against %s',
    (color) => {
      let guardTicks = 0;
      let stillTicks = 0;
      for (let seed = 1; seed <= DUELS; seed += 1) {
        const { ship, duel } = createDuel('olive', color, seed);
        for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) {
          const { left } = ship;
          duel.tick();
          if (!(ship as OliveShip).isGuarding) continue;
          guardTicks += 1;
          if (ship.left === left) stillTicks += 1;
        }
      }
      expect(guardTicks).toBeGreaterThan(0);
      expect(stillTicks / guardTicks).toBeLessThan(0.5);
    },
  );

  it.each(COLORS)(
    'never stays behind the barrier for longer than a second and a half against %s',
    (color) => {
      let longest = 0;
      for (let seed = 1; seed <= DUELS; seed += 1) {
        const { ship, duel } = createDuel('olive', color, seed);
        let ticks = 0;
        for (let i = 0; i < MAX_TICKS && !duel.outcome; i += 1) {
          duel.tick();
          ticks = (ship as OliveShip).barrier.isActive ? ticks + 1 : 0;
          longest = Math.max(longest, ticks);
        }
      }
      expect(longest).toBeGreaterThan(30);
      expect(longest).toBeLessThanOrEqual(94);
    },
  );

  it('raises the barrier against a bullet it has noticed, however far away', () => {
    expect(reactToBullet(new OliveShip(false), sharp, CLOSE)).toBe('barrier');
    expect(reactToBullet(new OliveShip(false), sharp, DISTANT)).toBe('barrier');
  });

  it('attacks instead if it has not noticed the bullet', () => {
    expect(reactToBullet(new OliveShip(false), blind, CLOSE)).toBe('burst');
  });

  it('may notice a bullet after all while its barrier can still come up, but not earlier', () => {
    expect(reactToBullet(new OliveShip(false), late(), DISTANT)).toBe('barrier');
    expect(reactToBullet(new OliveShip(false), late(), FAR)).toBe('burst');
    expect(reactToBullet(new OliveShip(false), sharp, FAR)).toBe('barrier');
  });

  it('does not try to raise a barrier that is broken', () => {
    const breakBarrier = (ship: OliveShip) => {
      ship.barrier.isBroken = true;
    };
    expect(reactToBullet(new OliveShip(false), sharp, CLOSE, breakBarrier)).toBe('burst');
  });
});

describe('defensive red ship', () => {
  /** Runs a duel against it and returns the outcome and every command it gave. */
  function train(color: ShipColor, seed: number, attacks: boolean) {
    const random = seeded(seed);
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

  it.each(COLORS)('only defends itself and can be beaten by %s', (color) => {
    const used = new Set<Command>();
    for (let seed = 1; seed <= 5; seed += 1) {
      const { outcome, hitPoint, commands } = train(color, seed, true);
      expect(outcome).toBe('win');
      expect(hitPoint).toBe(Ship.MAX_HIT_POINT);
      for (const command of commands) used.add(command);
    }
    expect([...used].sort()).toEqual(['avoid', 'barrier', 'stepLeft', 'stepRight', 'wait']);
  });

  it('saves the barrier and the dodge until it is under fire', () => {
    const { outcome, commands } = train('white', 1, false);
    expect(outcome).toBeNull();
    expect(commands).not.toContain('barrier');
    expect(commands).not.toContain('avoid');
  });
});
