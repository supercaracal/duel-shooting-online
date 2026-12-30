import { describe, expect, it } from 'vitest';
import { BezierBullet, LinearBullet, PincerBullet } from './bullet.ts';
import { BULLET_SIZE, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { COLORS, NavyShip, RedShip, SHIP_WIDTH, type ShipEvent, WhiteShip, createShip } from './ship.ts';

const RIGHT_EDGE = FIELD_WIDTH - SHIP_WIDTH;

const collect = () => {
  const events: ShipEvent['type'][] = [];
  return { events, listener: (_: unknown, event: ShipEvent) => void events.push(event.type) };
};

const repeat = (times: number, action: () => void) => {
  for (let i = 0; i < times; i += 1) action();
};

describe('moving', () => {
  it('keeps going after a step until halted, and stays within the field', () => {
    const ship = new WhiteShip(false);
    ship.execute('stepLeft', new RedShip(true));
    repeat(2, () => ship.move());
    expect(ship.left).toBe(RIGHT_EDGE - 20);
    repeat(100, () => ship.move());
    expect(ship.left).toBe(0);
    ship.execute('stepRight', new RedShip(true));
    repeat(100, () => ship.move());
    expect(ship.left).toBe(RIGHT_EDGE);
    ship.execute('stepLeft', new RedShip(true));
    ship.halt();
    ship.move();
    expect(ship.left).toBe(RIGHT_EDGE);
  });

  it('reverses left and right for the enemy', () => {
    const enemy = new WhiteShip(true);
    enemy.execute('stepLeft', new RedShip(false));
    enemy.move();
    expect(enemy.left).toBe(10);
  });
});

describe('taking bullets', () => {
  // The ship is at left 0 and faces down.
  it.each([
    { name: 'nose', top: 69, left: 30, used: true, hitPoint: 99 },
    { name: 'before the wing', top: 60, left: 70, used: false, hitPoint: 100 },
    { name: 'wing', top: 39, left: 70, used: true, hitPoint: 99 },
    { name: 'beside the ship', top: 20, left: 90, used: false, hitPoint: 100 },
    { name: 'outside the field', top: 9, left: 200, used: true, hitPoint: 100 },
  ])('$name', ({ top, left, used, hitPoint }) => {
    const enemy = new WhiteShip(true);
    expect(enemy.receive(new LinearBullet(top, left, false), -10)).toBe(used);
    expect(enemy.hitPoint).toBe(hitPoint);
  });

  it.each(['white', 'red', 'navy'] as const)('treats the upper and lower %s ship alike', (color) => {
    const upper = createShip(color, true);
    const lower = createShip(color, false);
    upper.left = 300;
    lower.left = RIGHT_EDGE - upper.left;
    const differences: unknown[] = [];
    for (const hasBarrier of [false, true]) {
      for (let top = 0; top <= 120; top += 1) {
        for (let left = 260; left <= 400; left += 1) {
          for (const ship of [upper, lower]) {
            if (ship instanceof RedShip) Object.assign(ship.barrier, { isActive: hasBarrier, height: 20 });
          }
          const isUsed = upper.receive(new LinearBullet(top, left, false), -10);
          // The same place, rotated by 180 degrees.
          const rotated = new LinearBullet(
            FIELD_HEIGHT - BULLET_SIZE - top,
            FIELD_WIDTH - BULLET_SIZE - left,
            true,
          );
          if (lower.receive(rotated, 10) !== isUsed || lower.hitPoint !== upper.hitPoint) {
            differences.push({ hasBarrier, top, left });
          }
          upper.hitPoint = 100;
          lower.hitPoint = 100;
        }
      }
    }
    expect(differences).toEqual([]);
  });

  it('never goes below zero and reports the defeat once', () => {
    const { events, listener } = collect();
    const enemy = new WhiteShip(true, listener);
    repeat(105, () => enemy.receive(new LinearBullet(60, 30, false), -10));
    expect(enemy.hitPoint).toBe(0);
    expect(events.filter((type) => type === 'lose')).toHaveLength(1);
    expect(events.filter((type) => type === 'hit')).toHaveLength(99);
  });
});

describe('PincerBullet', () => {
  const target = { left: 300, receive: () => false };

  it('swings out to its side and meets the other one at the target', () => {
    const start = { top: 345, left: 330 };
    const left = new PincerBullet(start, target.left, false, -1);
    const right = new PincerBullet(start, target.left, false, 1);
    const moveBoth = () => {
      left.move(target);
      right.move(target);
    };
    repeat(15, moveBoth);
    expect(left).toMatchObject({ top: 195, left: 330 - PincerBullet.BULGE });
    expect(right).toMatchObject({ top: 195, left: 330 + PincerBullet.BULGE });
    repeat(15, moveBoth);
    for (const bullet of [left, right]) {
      expect(bullet.top).toBe(45);
      expect(bullet.left).toBeCloseTo(330);
      expect(bullet.landingLeft).toBe(330);
    }
  });

  it('flies alike in both directions', () => {
    const rising = new PincerBullet({ top: 330, left: 100 }, 300, false, -1);
    const falling = new PincerBullet(
      { top: FIELD_HEIGHT - BULLET_SIZE - 330, left: FIELD_WIDTH - BULLET_SIZE - 100 },
      RIGHT_EDGE - 300,
      true,
      1,
    );
    repeat(30, () => {
      rising.move(target);
      falling.move(target);
      expect(falling.top).toBeCloseTo(FIELD_HEIGHT - BULLET_SIZE - rising.top);
      expect(falling.left).toBeCloseTo(FIELD_WIDTH - BULLET_SIZE - rising.left);
    });
  });
});

describe('fire interval', () => {
  it('is the same for every ship', () => {
    const intervals = COLORS.map((color) => createShip(color, false).fireInterval);
    expect(new Set(intervals)).toEqual(new Set([8]));
  });

  it.each([
    ['white', 'attack'],
    ['red', 'attack'],
    ['navy', 'machineGun'],
  ] as const)('limits the %s ship', (color, shot) => {
    const { events, listener } = collect();
    const ship = createShip(color, false, listener);
    const target = new WhiteShip(true);
    const ticks = ship.fireInterval * 3;
    repeat(ticks, () => {
      ship.execute('attack', target);
      ship.execute('attack', target);
      ship.moveWeapons(target);
    });
    expect(events.filter((type) => type === shot)).toHaveLength(3);
  });

  it('is shared by all fire commands but not by the heavy cannon', () => {
    const { events, listener } = collect();
    const ship = new WhiteShip(false, listener);
    const target = new NavyShip(true);
    for (const command of ['attack', 'drone', 'heavyCannon'] as const) ship.execute(command, target);
    expect(events).toEqual(['attack', 'heavyCannon']);
  });
});

describe('WhiteShip', () => {
  it('limits the number of drones', () => {
    const ship = new WhiteShip(false);
    repeat(9, () => {
      ship.reload = 0;
      ship.execute('drone', new RedShip(true));
    });
    expect(ship.drones).toHaveLength(5);
  });

  it('needs a cooldown after the heavy cannon', () => {
    const { events, listener } = collect();
    const ship = new WhiteShip(false, listener);
    const target = new NavyShip(true);
    ship.execute('heavyCannon', target);
    repeat(249, () => ship.moveWeapons(target));
    ship.execute('heavyCannon', target);
    expect(events).toEqual(['heavyCannon']);
    ship.moveWeapons(target);
    ship.execute('heavyCannon', target);
    expect(events).toEqual(['heavyCannon', 'heavyCannon']);
  });

  it.each([
    { command: 'attack', isEnemy: false, step: -10 },
    { command: 'attack', isEnemy: true, step: 10 },
    { command: 'heavyCannon', isEnemy: false, step: -15 },
    { command: 'heavyCannon', isEnemy: true, step: 15 },
  ] as const)('moves $command shots by $step', ({ command, isEnemy, step }) => {
    const ship = new WhiteShip(isEnemy);
    const target = new NavyShip(!isEnemy);
    ship.execute(command, target);
    while (ship.bullets.length === 0) ship.moveWeapons(target);
    const before = ship.bullets.map(({ top }) => top);
    ship.moveWeapons(target);
    expect(ship.bullets.map(({ top }, i) => top - (before[i] ?? 0))).toEqual(before.map(() => step));
  });
});

describe('RedShip', () => {
  it('is protected until the barrier breaks, and cannot shoot behind it', () => {
    const enemy = new RedShip(true);
    const target = new WhiteShip(false);
    enemy.execute('barrier', target);
    enemy.execute('attack', target);
    expect(enemy.bullets).toHaveLength(0);
    repeat(10, () => enemy.receive(new LinearBullet(80, 30, false), -10));
    expect(enemy.hitPoint).toBe(100);
    expect(enemy.barrier).toMatchObject({ isActive: false, isBroken: true, height: 0 });
    enemy.execute('barrier', target);
    expect(enemy.barrier.isActive).toBe(false);
  });

  it.each([
    { name: 'the white ship', bullet: new LinearBullet(80, 30, false), hits: 10 },
    { name: 'the red ship', bullet: new PincerBullet({ top: 80, left: 30 }, 0, false, 1), hits: 10 },
    {
      name: 'the navy ship',
      bullet: new BezierBullet({ top: 80, left: 30 }, { top: 60, left: 30 }, false),
      hits: 10,
    },
  ])('has a barrier that takes $hits hits of $name', ({ bullet, hits }) => {
    const { barrier } = new RedShip(true);
    barrier.raise();
    repeat(hits - 1, () => barrier.receive(bullet, -10, 0));
    expect(barrier.isActive).toBe(true);
    barrier.receive(bullet, -10, 0);
    expect(barrier.isActive).toBe(false);
  });

  it('reports once that the barrier has broken, but not that it was put away', () => {
    const { events, listener } = collect();
    const ship = new RedShip(true, listener);
    const target = new WhiteShip(false);
    const hit = () => ship.receive(new LinearBullet(80, 30, false), -10);
    ship.execute('barrier', target);
    repeat(9, hit);
    ship.execute('barrier', target);
    ship.execute('barrier', target);
    expect(events).not.toContain('barrierBreak');
    repeat(2, hit);
    expect(events.filter((type) => type === 'barrierBreak')).toHaveLength(1);
  });

  it('can put the barrier away to attack, but keeps the damage', () => {
    const { events, listener } = collect();
    const ship = new RedShip(true, listener);
    const target = new WhiteShip(false);
    ship.execute('barrier', target);
    repeat(4, () => ship.receive(new LinearBullet(80, 30, false), -10));
    ship.execute('barrier', target);
    expect(ship.barrier).toMatchObject({ isActive: false, isBroken: false, height: 12 });
    ship.execute('attack', target);
    expect(ship.bullets).toHaveLength(1);
    ship.execute('barrier', target);
    expect(ship.barrier).toMatchObject({ isActive: true, height: 12 });
    expect(events.filter((type) => type === 'barrier')).toHaveLength(2);
  });

  it('recovers the barrier only while it is away', () => {
    const { barrier } = new RedShip(true);
    barrier.raise();
    repeat(4, () => barrier.receive(new LinearBullet(80, 30, false), -10, 0));
    repeat(100, () => barrier.tick());
    expect(barrier.height).toBe(12);
    barrier.lower();
    repeat(50, () => barrier.tick());
    expect(barrier.height).toBeCloseTo(16);
    repeat(100, () => barrier.tick());
    expect(barrier.height).toBe(20);
  });

  it('cannot raise a broken barrier until it has fully recovered', () => {
    const { barrier } = new RedShip(true);
    barrier.raise();
    repeat(10, () => barrier.receive(new LinearBullet(80, 30, false), -10, 0));
    repeat(245, () => barrier.tick());
    expect(barrier.raise()).toBe(false);
    repeat(10, () => barrier.tick());
    expect(barrier.raise()).toBe(true);
    expect(barrier.height).toBe(20);
  });

  it('attacks with the drones once both are out', () => {
    const ship = new RedShip(false);
    const target = new WhiteShip(true);
    const useDrone = () => {
      ship.reload = 0;
      ship.execute('drone', target);
    };
    repeat(2, useDrone);
    expect(ship.bullets).toHaveLength(0);
    useDrone();
    expect(ship.drones).toHaveLength(2);
    expect(ship.bullets).toHaveLength(2);
  });

  it.each([true, false])('keeps its drones facing the target (enemy: %s)', (isEnemy) => {
    const ship = new RedShip(isEnemy);
    const target = new WhiteShip(!isEnemy);
    ship.left = 300;
    ship.execute('drone', target);
    const [drone] = ship.drones;
    if (!drone) throw new Error('No drone');
    for (const left of [0, 300, RIGHT_EDGE]) {
      target.left = left;
      repeat(10, () => ship.moveWeapons(target));
      const height = target.top + 30 - (drone.top + 15);
      const width = target.left + 45 - (drone.left + 15);
      const distance = Math.hypot(width, height);
      expect(Math.sin(drone.angle)).toBeCloseTo(width / distance);
      expect(-Math.cos(drone.angle)).toBeCloseTo(height / distance);
    }
  });

  it.each([
    [100, 500],
    [500, 100],
  ])('swings the bullets of the drones at %i and %i outwards', (first, second) => {
    const ship = new RedShip(false);
    const target = new WhiteShip(true);
    target.left = 300;
    for (const left of [first, second]) {
      ship.left = left;
      ship.reload = 0;
      ship.execute('drone', target);
    }
    ship.reload = 0;
    ship.execute('drone', target);
    const starts = ship.bullets.map(({ left }) => left);
    repeat(15, () => ship.moveWeapons(target));
    ship.bullets.forEach(({ left }, index) => {
      const start = starts[index] ?? 0;
      const straight = (start + 330) / 2;
      expect(Math.sign(left - straight)).toBe(Math.sign(start - 330));
    });
    repeat(30, () => ship.moveWeapons(target));
    expect(target.hitPoint).toBe(98);
  });

  it('reloads the drones after five attacks, and can still shoot by itself', () => {
    const { events, listener } = collect();
    const ship = new RedShip(false, listener);
    const target = new WhiteShip(true);
    const use = (command: 'attack' | 'drone') => {
      ship.reload = 0;
      ship.execute(command, target);
    };
    const countAttacks = () => events.filter((type) => type === 'droneAttack').length;
    repeat(2, () => use('drone'));
    expect(ship.droneAmmo).toBe(5);
    repeat(6, () => use('drone'));
    expect(countAttacks()).toBe(5);
    expect(ship.isReady('drone')).toBe(false);
    use('attack');
    expect(events.at(-1)).toBe('attack');
    repeat(RedShip.DRONE_COOLDOWN - 1, () => ship.moveWeapons(target));
    use('drone');
    expect(countAttacks()).toBe(5);
    ship.moveWeapons(target);
    expect(ship.droneAmmo).toBe(5);
    use('drone');
    expect(countAttacks()).toBe(6);
  });

  // The ship jumps from 300 to 210 or 390. The center is on the right.
  it.each([
    { name: 'towards the center without bullets', bullets: [], left: 390 },
    { name: 'away from a bullet', bullets: [new LinearBullet(300, 420, true)], left: 210 },
    {
      name: 'to the side whose bullet is farther away',
      bullets: [new LinearBullet(100, 240, true), new LinearBullet(300, 420, true)],
      left: 210,
    },
    {
      name: 'away from where a curving bullet lands',
      bullets: [new BezierBullet({ top: 60, left: 30 }, { top: 390, left: 420 }, true)],
      left: 210,
    },
  ])('dodges $name', ({ bullets, left }) => {
    const ship = new RedShip(false);
    const target = new WhiteShip(true);
    ship.left = 300;
    target.bullets = bullets;
    ship.execute('avoid', target);
    expect(ship.left).toBe(left);
  });

  it('dodges away from a bullet as the enemy too', () => {
    const enemy = new RedShip(true);
    const target = new WhiteShip(false);
    enemy.left = 300;
    target.bullets = [new LinearBullet(200, 420, false)];
    expect(enemy.chooseDodge(target)).toBe('avoidRight');
    enemy.execute('avoid', target);
    expect(enemy.left).toBe(210);
  });

  it('needs an interval between dodges, but can shoot in the meantime', () => {
    const { events, listener } = collect();
    const ship = new RedShip(false, listener);
    const target = new WhiteShip(true);
    ship.execute('avoidLeft', target);
    for (const command of ['avoid', 'avoidLeft', 'avoidRight', 'attack'] as const) {
      ship.execute(command, target);
    }
    expect(events).toEqual(['avoid', 'attack']);
    repeat(RedShip.DODGE_INTERVAL - 1, () => ship.moveWeapons(target));
    ship.execute('avoid', target);
    expect(events).toEqual(['avoid', 'attack']);
    ship.moveWeapons(target);
    ship.execute('avoid', target);
    expect(events).toEqual(['avoid', 'attack', 'avoid']);
  });

  it('never dodges out of the field', () => {
    const ship = new RedShip(false);
    const target = new WhiteShip(true);
    target.bullets = [new LinearBullet(300, 570, true)];
    ship.execute('avoidRight', target);
    expect(ship.left).toBe(RIGHT_EDGE);
    ship.execute('avoid', target);
    expect(ship.left).toBe(RIGHT_EDGE - SHIP_WIDTH);
  });
});

it('ignores commands for other ships', () => {
  const ship = new NavyShip(false);
  ship.execute('heavyCannon', new WhiteShip(true));
  expect(ship.bullets).toHaveLength(0);
});
