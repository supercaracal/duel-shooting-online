import { describe, expect, it } from 'vitest';
import { AimedBullet, LinearBullet } from './bullet.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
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

describe('funnel attack', () => {
  it('waits in the middle, and shoots five times with each funnel while F is repeated', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('funnel', target);
    tick(80);
    expect(ship.bullets).toHaveLength(0);
    expect(ship.funnels.every(({ canShoot }) => canShoot)).toBe(true);
    const starts = new Map<unknown, number>();
    for (let i = 0; i < 60; i += 1) {
      // Not after the last volley, or the funnels would leave again.
      if (count(events, 'funnelAttack') < 5) ship.execute('funnel', target);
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
    expect(ship.funnels.every(({ isStored }) => isStored)).toBe(true);
    expect(target.hitPoint).toBe(80);
  });

  it('has to bring back funnels without ammo before the next attack', () => {
    const { ship, target, events } = createSides();
    const emptied = new Set<unknown>();
    for (let i = 0; i < 300 && count(events, 'funnelGo') < 2; i += 1) {
      ship.execute('funnel', target);
      ship.moveWeapons(target);
      for (const funnel of ship.funnels) if (funnel.ammo === 0) emptied.add(funnel);
    }
    expect(emptied.size).toBe(4);
    expect(count(events, 'funnelGo')).toBe(2);
    expect(ship.funnels.every(({ ammo }) => ammo === 5)).toBe(true);
  });

  it('does not get ammo back by switching modes on the way', () => {
    const { ship, target, tick } = createSides();
    ship.execute('funnel', target);
    tick(80);
    ship.execute('funnel', target);
    tick(10);
    ship.execute('barrier', target);
    tick(3);
    ship.execute('funnel', target);
    expect(ship.funnels.map(({ ammo }) => ammo)).toEqual([4, 4, 4, 4]);
    expect(ship.funnels.every(({ isAttacking }) => isAttacking)).toBe(true);
  });

  it('looks the same to the upper and lower ship', () => {
    const upper = createSides(true);
    const lower = createSides(false);
    upper.ship.left = FIELD_WIDTH - SHIP_WIDTH - lower.ship.left;
    upper.target.left = FIELD_WIDTH - SHIP_WIDTH - lower.target.left;
    for (const command of ['funnel', 'barrier', 'funnel'] as const) {
      for (const { ship, target } of [upper, lower]) {
        ship.reload = 0;
        ship.execute(command, target);
      }
      for (let i = 0; i < 40; i += 1) {
        upper.tick(1);
        lower.tick(1);
        upper.ship.funnels.forEach((funnel, index) => {
          const other = lower.ship.funnels[index];
          if (!funnel.isVisible) return;
          expect(funnel.top).toBeCloseTo(FIELD_HEIGHT - 30 - (other?.top ?? 0));
          expect(funnel.left).toBeCloseTo(FIELD_WIDTH - 30 - (other?.left ?? 0));
        });
      }
    }
  });
});

describe('barrier', () => {
  it('raises the barrier only once the funnels are in place', () => {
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

  it('keeps the funnels beside the barrier while the ship moves', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(80);
    const offsets = () => ship.funnels.map(({ left }) => left - ship.left);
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
    ship.execute('funnel', target);
    tick(20);
    ship.execute('barrier', target);
    tick(60);
    expect(ship.barrier.isActive).toBe(true);
    ship.execute('funnel', target);
    expect(ship.barrier.isActive).toBe(false);
    tick(80);
    ship.execute('funnel', target);
    tick(40);
    expect(target.hitPoint).toBe(96);
  });

  it('takes twice as many hits as Red Comet, then has to recover fully', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    hit(ship, 19);
    expect(ship.barrier.isActive).toBe(true);
    hit(ship, 1);
    expect(ship.hitPoint).toBe(100);
    expect(ship.barrier.isActive).toBe(false);
    hit(ship, 1);
    tick(245);
    ship.execute('barrier', target);
    expect(ship.isGuarding).toBe(false);
    tick(10);
    ship.execute('barrier', target);
    expect(ship.isGuarding).toBe(true);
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
    expect(ship.barrier.strength).toBe(20);
  });
});

describe('full burst', () => {
  it.each([false, true])('fires 25 bullets in five columns (upper ship: %s)', (isEnemy) => {
    const { ship, target, events, tick } = createSides(isEnemy);
    target.left = 0;
    ship.execute('fullBurst', target);
    ship.execute('attack', target);
    const lefts = new Map<unknown, number>();
    for (let i = 0; i < 80; i += 1) {
      tick(1);
      for (const bullet of ship.bullets) lefts.set(bullet, bullet.left);
    }
    expect(lefts.size).toBe(25);
    const columns = [...new Set(lefts.values())].sort((a, b) => a - b);
    expect(columns).toEqual([240, 285, 330, 375, 420]);
    expect(count(events, 'megaCannon')).toBe(1);
    tick(60);
    expect(ship.funnels.every(({ isStored }) => isStored)).toBe(true);
  });

  it('needs a cooldown', () => {
    const { ship, target, events, tick } = createSides();
    ship.execute('fullBurst', target);
    tick(OliveShip.BURST_COOLDOWN - 1);
    ship.execute('fullBurst', target);
    expect(ship.isBursting).toBe(false);
    tick(1);
    ship.execute('fullBurst', target);
    expect(ship.isBursting).toBe(true);
    expect(count(events, 'funnelGo')).toBe(2);
  });

  it('can start from the other modes, and be given up for the barrier only', () => {
    const { ship, target, tick } = createSides();
    ship.execute('barrier', target);
    tick(65);
    ship.execute('fullBurst', target);
    expect(ship.barrier.isActive).toBe(false);
    ship.execute('funnel', target);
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
