import { describe, expect, it } from 'vitest';
import { parseAction } from '../shared/messages.ts';
import { LinearBullet } from './bullet.ts';
import { type Command, COMMANDS } from './command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { OnlineDuel } from './online-duel.ts';
import { OliveShip, RedShip, SHIP_WIDTH, type ShipColor, createShip } from './ship.ts';
import { type ShipAction, captureState } from './sync.ts';
import { createRandom } from './testing.ts';

/** One player's copy of the duel, with the messages it has sent. */
function createSide(color: ShipColor, enemyColor: ShipColor, nextCommand: () => Command | null) {
  const sent: ShipAction[] = [];
  const ships = { ship: createShip(color, false), enemy: createShip(enemyColor, true) };
  const duel = new OnlineDuel(ships, { nextCommand }, (action) => {
    sent.push(structuredClone(action));
  });
  return { ...ships, duel, sent };
}

const mirror = (left: number) => FIELD_WIDTH - SHIP_WIDTH - left;

describe('OnlineDuel', () => {
  it.each([
    ['white', 'red', 1],
    ['white', 'red', 5],
    ['navy', 'red', 3],
    ['navy', 'red', 4],
    ['white', 'navy', 1],
    ['olive', 'white', 1],
    ['olive', 'red', 2],
    ['olive', 'navy', 3],
    ['white', 'white', 1],
    ['red', 'red', 1],
    ['navy', 'navy', 1],
    ['olive', 'olive', 1],
  ] as const)('shows both players the same duel (%s vs %s, seed %i)', (color, enemyColor, seed) => {
    const random = createRandom(seed);
    const nextCommand = () =>
      random() < 0.3 ? (COMMANDS[Math.floor(random() * COMMANDS.length)] ?? null) : null;
    const a = createSide(color, enemyColor, nextCommand);
    const b = createSide(enemyColor, color, nextCommand);
    let drift = 0;
    for (let i = 0; i < 3000 && !a.duel.isLost && !b.duel.isLost; i += 1) {
      a.duel.tick();
      b.duel.tick();
      for (const action of a.sent.splice(0)) b.duel.receive(action);
      for (const action of b.sent.splice(0)) a.duel.receive(action);
      expect(b.enemy.left).toBe(mirror(a.ship.left));
      expect(a.enemy.left).toBe(mirror(b.ship.left));
      drift = Math.max(
        drift,
        Math.abs(b.enemy.hitPoint - a.ship.hitPoint),
        Math.abs(a.enemy.hitPoint - b.ship.hitPoint),
      );
    }
    // Commands arrive after a tick is over, so a hit can differ until the next sync.
    expect(drift).toBeLessThanOrEqual(1);
    expect(a.ship.hitPoint).toBeLessThan(100);
    expect(b.ship.hitPoint).toBeLessThan(100);
  });

  it('continues when only the enemy looks defeated', () => {
    const { duel, enemy } = createSide('white', 'red', () => null);
    enemy.hitPoint = 0;
    duel.tick();
    expect(duel.isLost).toBe(false);
    duel.receive({
      command: 'attack',
      state: {
        hitPoint: 7,
        left: 100,
        reload: 0,
        red: {
          barrier: { isActive: false, height: 20, isBroken: false },
          funnels: [],
          dodgeCooldown: 0,
          funnelAmmo: 5,
          funnelCooldown: 0,
        },
      },
    });
    expect(enemy.hitPoint).toBe(7);
    expect(enemy.left).toBe(mirror(100));
    expect(enemy.bullets).toHaveLength(1);
  });

  it('rotates the funnels of the enemy by 180 degrees', () => {
    const { duel, enemy } = createSide('white', 'red', () => null);
    const pilot = new RedShip(false);
    pilot.execute('funnel', enemy);
    const [own] = pilot.funnels;
    if (!own) throw new Error('No funnel');
    const state = {
      hitPoint: 100,
      left: pilot.left,
      reload: 0,
      red: {
        barrier: { isActive: false, height: 20, isBroken: false },
        funnels: [{ ...own }],
        dodgeCooldown: 0,
        funnelAmmo: 5,
        funnelCooldown: 0,
      },
    };
    duel.receive({ command: 'wait', state });
    for (let i = 0; i < 20; i += 1) {
      const [seen] = (enemy as RedShip).funnels;
      own.move(enemy);
      seen?.move(duel.ship);
      expect(seen?.top).toBeCloseTo(480 - 30 - own.top);
      expect(seen?.left).toBeCloseTo(FIELD_WIDTH - 30 - own.left);
    }
  });

  it('tells the opponent which way the ship dodged', () => {
    const a = createSide('red', 'white', () => 'avoid');
    const b = createSide('white', 'red', () => null);
    a.ship.left = 300;
    // Only one of the players sees the bullet.
    a.enemy.bullets = [new LinearBullet(300, 420, true)];
    a.duel.tick();
    expect(a.sent.map(({ command }) => command)).toEqual(['avoidLeft']);
    for (const action of a.sent) b.duel.receive(action);
    expect(a.ship.left).toBe(210);
    expect(b.enemy.left).toBe(mirror(210));
  });

  it('shows every shot even when the commands arrive closer together', () => {
    const { duel, enemy } = createSide('red', 'navy', () => null);
    const state = { hitPoint: 100, left: 300, reload: 0 };
    duel.receive({ command: 'attack', state });
    duel.receive({ command: 'attack', state });
    // The opponent's own ship was not ready for this one.
    duel.receive({ command: 'attack', state: { ...state, reload: 5 } });
    expect(enemy.bullets).toHaveLength(6);
  });

  it('follows the dodge interval of the opponent', () => {
    const { duel, enemy } = createSide('white', 'red', () => null);
    const dodge = (left: number, dodgeCooldown: number) => {
      const barrier = { isActive: false, height: 20, isBroken: false };
      const red = { barrier, funnels: [], dodgeCooldown, funnelAmmo: 5, funnelCooldown: 0 };
      duel.receive({ command: 'avoidLeft', state: { hitPoint: 100, left, reload: 0, red } });
    };
    dodge(500, 0);
    dodge(410, 0);
    expect(enemy.left).toBe(mirror(320));
    // The opponent's own ship was not ready for this one.
    dodge(320, 5);
    expect(enemy.left).toBe(mirror(320));
  });

  it('shows the opponent the same funnel attacks and reloading', () => {
    const a = createSide('red', 'white', () => 'funnel');
    const b = createSide('white', 'red', () => null);
    const own = a.ship as RedShip;
    const seen = b.enemy as RedShip;
    let reloads = 0;
    for (let i = 0; i < 400; i += 1) {
      const before = own.funnelAmmo;
      a.duel.tick();
      b.duel.tick();
      for (const action of a.sent.splice(0)) b.duel.receive(action);
      expect(seen.funnelAmmo).toBe(own.funnelAmmo);
      expect(seen.funnelCooldown).toBe(own.funnelCooldown);
      expect(seen.bullets).toHaveLength(own.bullets.length);
      if (before === 0 && own.funnelAmmo > 0) reloads += 1;
    }
    expect(reloads).toBe(2);
  });

  it('shows the opponent a barrier that is put away and raised again', () => {
    const a = createSide('red', 'white', () => 'barrier');
    const b = createSide('white', 'red', () => null);
    const step = () => {
      a.duel.tick();
      for (const action of a.sent.splice(0)) b.duel.receive(action);
      return [a.ship, b.enemy].map((ship) => (ship as RedShip).barrier);
    };
    for (const barrier of step()) expect(barrier).toMatchObject({ isActive: true, height: 20 });
    // Only the owner of the ship knows about this hit.
    a.ship.receive(new LinearBullet(370, a.ship.left + 30, true), 10);
    for (const barrier of step()) expect(barrier).toMatchObject({ isActive: false, height: 18 });
    const [own, seen] = step();
    expect(own?.isActive).toBe(true);
    expect(own?.height).toBeGreaterThan(18);
    expect(seen).toMatchObject({ isActive: true, height: own?.height });
  });

  /** Compares the ship with what the opponent sees of it. */
  const expectSameOlive = (own: OliveShip, seen: OliveShip) => {
    expect(seen.isGuarding).toBe(own.isGuarding);
    expect(seen.barrier).toEqual(own.barrier);
    expect(seen.burstRows).toBe(own.burstRows);
    expect(seen.bullets).toHaveLength(own.bullets.length);
    for (const [index, funnel] of own.funnels.entries()) {
      const other = seen.funnels[index];
      expect(other?.isVisible).toBe(funnel.isVisible);
      expect(other?.ammo).toBe(funnel.ammo);
      if (!funnel.isVisible) continue;
      expect(other?.top).toBeCloseTo(FIELD_HEIGHT - 30 - funnel.top);
      expect(other?.left).toBeCloseTo(FIELD_WIDTH - 30 - funnel.left);
      expect(Math.cos((other?.angle ?? 0) - funnel.angle)).toBeCloseTo(-1);
    }
  };

  it.each([
    ['its funnels', ['funnel', 'stepLeft', 'funnel', 'wait', 'funnel']],
    ['its barrier', ['barrier', 'stepLeft', 'stepRight', 'wait', 'barrier']],
    ['the full burst', ['fullBurst', 'stepLeft', 'wait', 'attack', 'funnel']],
  ] as const)('shows the opponent %s of Olive Tank', (_, commands) => {
    let next: Command | null = null;
    const a = createSide('olive', 'navy', () => next);
    const b = createSide('navy', 'olive', () => null);
    for (let tick = 0; tick < 400; tick += 1) {
      next = tick % 60 === 0 ? (commands[tick / 60] ?? null) : null;
      a.duel.tick();
      b.duel.tick();
      for (const action of a.sent.splice(0)) {
        // As the server relays it.
        const relayed = parseAction(action, 'olive');
        if (!relayed) throw new Error('Rejected');
        b.duel.receive(relayed);
      }
      expectSameOlive(a.ship as OliveShip, b.enemy as OliveShip);
    }
  });

  it('corrects everything about Olive Tank with a single command', () => {
    const own = new OliveShip(false);
    const target = createShip('navy', true);
    own.execute('fullBurst', target);
    for (let i = 0; i < 40; i += 1) own.moveWeapons(target);
    own.barrier.strength = 12;
    expect(own.isBursting).toBe(true);

    const { duel, ship, enemy } = createSide('navy', 'olive', () => null);
    duel.receive({ command: 'wait', state: captureState(own) });
    own.bullets = [];
    for (let i = 0; i < 100; i += 1) {
      own.moveWeapons(target);
      enemy.moveWeapons(ship);
      expectSameOlive(own, enemy as OliveShip);
    }
    expect(own.isBursting).toBe(false);
  });

  it('never sends a state of Olive Tank that the server rejects', () => {
    const random = createRandom(7);
    const target = createShip('navy', true);
    const ship = new OliveShip(false);
    const commands = ['stepLeft', 'stepRight', 'funnel', 'barrier', 'fullBurst'] as const;
    for (let i = 0; i < 20_000; i += 1) {
      ship.move();
      ship.moveWeapons(target);
      target.left = random() * (FIELD_WIDTH - SHIP_WIDTH);
      const action = { command: 'wait', state: captureState(ship) };
      if (!parseAction(action, 'olive')) throw new Error(JSON.stringify(action));
      if (random() < 0.05) {
        ship.execute(commands[Math.floor(random() * commands.length)] ?? 'wait', target);
      }
    }
  });

  it('does not correct the position during a move', () => {
    const { duel, enemy } = createSide('red', 'navy', () => null);
    duel.receive({ command: 'stepLeft', state: { hitPoint: 100, left: 300, reload: 0 } });
    expect(enemy.left).toBe(0);
  });
});
