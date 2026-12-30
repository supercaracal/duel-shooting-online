import { describe, expect, it } from 'vitest';
import { AimedBullet, LinearBullet } from './bullet.ts';
import { BULLET_SIZE, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { OliveShip, SHIP_WIDTH, type ShipEvent, WhiteShip } from './ship.ts';

const collect = () => {
  const events: ShipEvent['type'][] = [];
  return { events, listener: (_: unknown, event: ShipEvent) => void events.push(event.type) };
};

const createSides = (isEnemy = false) => {
  const { events, listener } = collect();
  const ship = new OliveShip(isEnemy, listener);
  const target = new WhiteShip(!isEnemy);
  ship.left = 300;
  target.left = 300;
  const tick = (times: number) => {
    for (let i = 0; i < times; i += 1) ship.moveWeapons(target);
  };
  return { ship, target, events, tick };
};

const count = (events: readonly string[], type: ShipEvent['type']) =>
  events.filter((event) => event === type).length;

const hit = (ship: OliveShip, times: number) => {
  for (let i = 0; i < times; i += 1) ship.receive(new LinearBullet(370, ship.left + 30, true), 10);
};

describe('drone attack', () => {
  it('waits in the middle, and shoots five times with each drone while F is repeated', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('drone', target);
    tick(80);
    expect(ship.bullets).toHaveLength(0);
    expect(ship.drones.every(({ canShoot }) => canShoot)).toBe(true);
    const starts = new Map<unknown, number>();
    for (let i = 0; i < 60; i += 1) {
      // Not after the last volley, or the drones would leave again.
      if (count(events, 'droneAttack') < 5) ship.execute('drone', target);
      tick(1);
      for (const bullet of ship.bullets) {
        if (!starts.has(bullet)) starts.set(bullet, bullet.top);
      }
    }
    expect(starts.size).toBe(20);
    for (const top of starts.values()) {
      expect(Math.abs(top + 15 - FIELD_HEIGHT / 2)).toBeLessThan(80);
    }
    tick(100);
    expect(ship.drones.every(({ isStored }) => isStored)).toBe(true);
    expect(target.hitPoint).toBe(80);
  });

  it('has to bring back drones without ammo before the next attack', () => {
    const { ship, target, events } = createSides();
    const emptied = new Set<unknown>();
    for (let i = 0; i < 300 && count(events, 'droneLaunch') < 2; i += 1) {
      ship.execute('drone', target);
      ship.moveWeapons(target);
      for (const drone of ship.drones) if (drone.ammo === 0) emptied.add(drone);
    }
    expect(emptied.size).toBe(4);
    expect(count(events, 'droneLaunch')).toBe(2);
    expect(ship.drones.every(({ ammo }) => ammo === 5)).toBe(true);
  });

  it('does not get ammo back by switching modes on the way', () => {
    const { ship, target, tick } = createSides();
    ship.execute('drone', target);
    tick(80);
    ship.execute('drone', target);
    tick(10);
    ship.execute('barrier', target);
    tick(3);
    ship.execute('drone', target);
    expect(ship.drones.map(({ ammo }) => ammo)).toEqual([4, 4, 4, 4]);
    expect(ship.drones.every(({ isAttacking }) => isAttacking)).toBe(true);
  });

  it('looks the same to the upper and lower ship', () => {
    const upper = createSides(true);
    const lower = createSides(false);
    upper.ship.left = FIELD_WIDTH - SHIP_WIDTH - lower.ship.left;
    upper.target.left = FIELD_WIDTH - SHIP_WIDTH - lower.target.left;
    for (const command of ['drone', 'barrier', 'drone'] as const) {
      for (const { ship, target } of [upper, lower]) {
        ship.reload = 0;
        ship.execute(command, target);
      }
      for (let i = 0; i < 40; i += 1) {
        upper.tick(1);
        lower.tick(1);
        upper.ship.drones.forEach((drone, index) => {
          const other = lower.ship.drones[index];
          if (!drone.isVisible) return;
          expect(drone.top).toBeCloseTo(FIELD_HEIGHT - 30 - (other?.top ?? 0));
          expect(drone.left).toBeCloseTo(FIELD_WIDTH - 30 - (other?.left ?? 0));
        });
      }
    }
  });
});

describe('barrier', () => {
  it('raises the barrier only once the drones are in place', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('barrier', target);
    tick(5);
    expect(ship.barrier.isActive).toBe(false);
    tick(60);
    expect(ship.barrier.isActive).toBe(true);
    expect(count(events, 'barrier')).toBe(1);
    ship.execute('attack', target);
    expect(ship.bullets).toHaveLength(0);
  });

  it('comes up even while the ship keeps changing direction', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    for (let i = 0; i < 60; i += 1) {
      ship.left += i % 20 < 10 ? 10 : -10;
      tick(1);
    }
    expect(ship.barrier.isActive).toBe(true);
  });

  it('keeps the drones beside the barrier while the ship moves', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(80);
    const offsets = () => ship.drones.map(({ left }) => left - ship.left);
    const before = offsets();
    for (let i = 0; i < 60; i += 1) {
      ship.left += i % 20 < 10 ? 10 : -10;
      tick(1);
      offsets().forEach((offset, index) => {
        expect(Math.abs(offset - (before[index] ?? 0))).toBeLessThan(1);
      });
    }
  });

  it('can replace an attack, and the other way round', () => {
    const { ship, target, tick } = createSides();
    ship.execute('drone', target);
    tick(20);
    ship.execute('barrier', target);
    tick(60);
    expect(ship.barrier.isActive).toBe(true);
    ship.execute('drone', target);
    expect(ship.barrier.isActive).toBe(false);
    tick(80);
    ship.execute('drone', target);
    tick(40);
    expect(target.hitPoint).toBe(96);
  });

  it('takes twice as many hits as the red ship, then has to recover fully', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    hit(ship, 9);
    expect(count(events, 'barrierBreak')).toBe(0);
    hit(ship, 1);
    expect(count(events, 'barrierBreak')).toBe(1);
    hit(ship, 9);
    expect(ship.barrier.isActive).toBe(true);
    expect(count(events, 'barrierBreak')).toBe(1);
    hit(ship, 1);
    expect(ship.hitPoint).toBe(100);
    expect(ship.barrier.isActive).toBe(false);
    hit(ship, 1);
    expect(count(events, 'barrierBreak')).toBe(2);
    tick(495);
    ship.execute('barrier', target);
    expect(ship.isGuarding).toBe(false);
    tick(10);
    ship.execute('barrier', target);
    expect(ship.isGuarding).toBe(true);
  });

  it('recovers even while the drones are out, broken or not', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    hit(ship, 20);
    tick(1);
    ship.execute('drone', target);
    tick(249);
    expect(ship.drones.some(({ isStored }) => isStored)).toBe(false);
    expect(ship.barrier.strength).toBeCloseTo(20);
    expect(ship.barrier.isBroken).toBe(true);

    const whole = createSides();
    whole.ship.execute('barrier', whole.target);
    whole.tick(65);
    hit(whole.ship, 10);
    whole.ship.execute('drone', whole.target);
    whole.tick(125);
    expect(whole.ship.drones.some(({ isStored }) => isStored)).toBe(false);
    expect(whole.ship.barrier.strength).toBeCloseTo(30);
  });

  it('keeps its damage when it is put away and raised again', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    hit(ship, 10);
    ship.execute('barrier', target);
    expect(ship.barrier.isActive).toBe(false);
    ship.execute('barrier', target);
    tick(65);
    expect(ship.barrier.isActive).toBe(true);
    expect(ship.barrier.strength).toBeGreaterThan(20);
    expect(ship.barrier.strength).toBeLessThan(27);
  });
});

describe('burst', () => {
  it.each([false, true])('fires 25 bullets in five columns (upper ship: %s)', (isEnemy) => {
    const { ship, target, events, tick } = createSides(isEnemy);
    target.left = 0;
    ship.execute('burst', target);
    ship.execute('attack', target);
    const lefts = new Map<unknown, number>();
    for (let i = 0; i < 80; i += 1) {
      tick(1);
      for (const bullet of ship.bullets) lefts.set(bullet, bullet.left);
    }
    expect(lefts.size).toBe(25);
    // Not exactly in line, because the drones shoot from where they are.
    const columns = [240, 285, 330, 375, 420].map(
      (column) => [...lefts.values()].filter((left) => Math.abs(left - column) < 16).length,
    );
    expect(columns).toEqual([5, 5, 5, 5, 5]);
    expect(count(events, 'burst')).toBe(5);
    tick(60);
    expect(ship.drones.every(({ isStored }) => isStored)).toBe(true);
  });

  it.each([
    ['at the left edge', 0, 0],
    ['at the right edge', FIELD_WIDTH - SHIP_WIDTH, 0],
    ['on the way to the left edge', 250, -10],
    ['on the way to the right edge', FIELD_WIDTH - SHIP_WIDTH - 250, 10],
    ['on the way out of the left edge', 0, 10],
    ['on the way out of the right edge', FIELD_WIDTH - SHIP_WIDTH, -10],
  ])('stays within the field and leaves no gap for a ship %s', (_, start, step) => {
    for (const isEnemy of [false, true]) {
      const { ship, target, events, tick } = createSides(isEnemy);
      ship.left = start;
      ship.execute('burst', target);
      const seen = new Set<unknown>();
      const rowTicks: number[] = [];
      for (let i = 0; i < 80; i += 1) {
        ship.left = Math.min(Math.max(ship.left + step, 0), FIELD_WIDTH - SHIP_WIDTH);
        const rows = count(events, 'burst');
        tick(1);
        if (count(events, 'burst') === rows) continue;
        rowTicks.push(i);
        const row = ship.bullets.filter((bullet) => !seen.has(bullet));
        for (const bullet of row) seen.add(bullet);
        const lefts = row.map(({ left }) => left).sort((a, b) => a - b);
        expect(lefts).toHaveLength(5);
        expect(lefts[0]).toBeGreaterThanOrEqual(0);
        expect(lefts[4]).toBeLessThanOrEqual(FIELD_WIDTH - BULLET_SIZE);
        // A ship is hit by any bullet in a range of 110px.
        lefts.slice(1).forEach((left, index) => {
          expect(left - (lefts[index] ?? 0)).toBeLessThan(110);
        });
      }
      const first = rowTicks[0] ?? 0;
      expect(rowTicks).toEqual([0, 5, 10, 15, 20].map((ticks) => first + ticks));
    }
  });

  it('needs a cooldown', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('burst', target);
    tick(OliveShip.BURST_COOLDOWN - 1);
    ship.execute('burst', target);
    expect(ship.isBursting).toBe(false);
    tick(1);
    ship.execute('burst', target);
    expect(ship.isBursting).toBe(true);
    expect(count(events, 'droneLaunch')).toBe(2);
  });

  it('can start from the other modes, and be given up for the barrier only', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    ship.execute('burst', target);
    expect(ship.barrier.isActive).toBe(false);
    ship.execute('drone', target);
    expect(ship.isBursting).toBe(true);
    ship.execute('barrier', target);
    expect(ship.isBursting).toBe(false);
    tick(65);
    expect(ship.barrier.isActive).toBe(true);
    expect(ship.bullets).toHaveLength(0);
  });
});

it('tells where an aimed bullet lands', () => {
  const bullet = new AimedBullet({ top: 225, left: 100 }, 300, false);
  const target = { left: 300, receive: () => false };
  while (bullet.top > 45) bullet.move(target);
  expect(Math.abs(bullet.left - bullet.landingLeft)).toBeLessThan(10);
});
