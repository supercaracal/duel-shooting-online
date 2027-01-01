import { describe, expect, it } from 'vitest';
import { parseAction } from '../shared/messages.ts';
import { LinearBullet } from './bullet.ts';
import { type Command, COMMANDS } from './command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { LivingDrone } from './living-drone.ts';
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
    ['white', 'red', 4],
    ['white', 'red', 5],
    ['navy', 'red', 3],
    ['navy', 'red', 4],
    ['white', 'navy', 1],
    ['olive', 'white', 1],
    ['olive', 'red', 4],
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
          drones: [],
          dodgeCooldown: 0,
          droneAmmo: 5,
          droneCooldown: 0,
        },
      },
    });
    expect(enemy.hitPoint).toBe(7);
    expect(enemy.left).toBe(mirror(100));
    expect(enemy.bullets).toHaveLength(1);
  });

  it('rotates the drones of the enemy by 180 degrees', () => {
    const { duel, enemy } = createSide('white', 'red', () => null);
    const pilot = new RedShip(false);
    pilot.execute('drone', enemy);
    const [own] = pilot.drones;
    if (!own) throw new Error('No drone');
    const state = {
      hitPoint: 100,
      left: pilot.left,
      reload: 0,
      red: {
        barrier: { isActive: false, height: 20, isBroken: false },
        drones: [{ ...own }],
        dodgeCooldown: 0,
        droneAmmo: 5,
        droneCooldown: 0,
      },
    };
    duel.receive({ command: 'wait', state });
    for (let i = 0; i < 20; i += 1) {
      const [seen] = (enemy as RedShip).drones;
      own.move();
      seen?.move();
      expect(seen?.top).toBeCloseTo(480 - 30 - own.top);
      expect(seen?.left).toBeCloseTo(FIELD_WIDTH - 30 - own.left);
    }
  });

  it('tells the opponent which way the ship dodged', () => {
    const a = createSide('red', 'white', () => 'dodge');
    const b = createSide('white', 'red', () => null);
    a.ship.left = 300;
    // Only one of the players sees the bullet.
    a.enemy.bullets = [new LinearBullet(300, 420, true)];
    a.duel.tick();
    expect(a.sent.map(({ command }) => command)).toEqual(['dodgeLeft']);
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
      const red = { barrier, drones: [], dodgeCooldown, droneAmmo: 5, droneCooldown: 0 };
      duel.receive({ command: 'dodgeLeft', state: { hitPoint: 100, left, reload: 0, red } });
    };
    dodge(500, 0);
    dodge(410, 0);
    expect(enemy.left).toBe(mirror(320));
    // The opponent's own ship was not ready for this one.
    dodge(320, 5);
    expect(enemy.left).toBe(mirror(320));
  });

  it('shows the opponent the same drone attacks and reloading', () => {
    const a = createSide('red', 'white', () => 'drone');
    const b = createSide('white', 'red', () => null);
    const own = a.ship as RedShip;
    const seen = b.enemy as RedShip;
    let reloads = 0;
    for (let i = 0; i < 400; i += 1) {
      const before = own.droneAmmo;
      a.duel.tick();
      b.duel.tick();
      for (const action of a.sent.splice(0)) b.duel.receive(action);
      expect(seen.droneAmmo).toBe(own.droneAmmo);
      expect(seen.droneCooldown).toBe(own.droneCooldown);
      expect(seen.bullets).toHaveLength(own.bullets.length);
      if (before === 0 && own.droneAmmo > 0) reloads += 1;
    }
    expect(reloads).toBe(4);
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
    expect(own?.height).toBe(18);
    expect(seen).toMatchObject({ isActive: true, height: own?.height });
  });

  /** Compares the ship with what the opponent sees of it. */
  const expectSameOlive = (own: OliveShip, seen: OliveShip) => {
    expect(seen.isGuarding).toBe(own.isGuarding);
    expect(seen.barrier).toEqual(own.barrier);
    expect(seen.burstRows).toBe(own.burstRows);
    expect(seen.bullets).toHaveLength(own.bullets.length);
    for (const [index, drone] of own.drones.entries()) {
      const other = seen.drones[index];
      expect(other?.isVisible).toBe(drone.isVisible);
      expect(other?.ammo).toBe(drone.ammo);
      if (!drone.isVisible) continue;
      expect(other?.top).toBeCloseTo(FIELD_HEIGHT - 30 - drone.top);
      expect(other?.left).toBeCloseTo(FIELD_WIDTH - 30 - drone.left);
      expect(Math.cos((other?.angle ?? 0) - drone.angle)).toBeCloseTo(-1);
    }
  };

  it.each([
    ['its drones', ['drone', 'stepLeft', 'drone', 'wait', 'drone']],
    ['its barrier', ['barrier', 'stepLeft', 'stepRight', 'wait', 'barrier']],
    ['the burst', ['burst', 'stepLeft', 'wait', 'attack', 'drone']],
  ] as const)('shows the opponent %s of the olive ship', (_, commands) => {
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

  it('corrects everything about the olive ship with a single command', () => {
    const own = new OliveShip(false);
    const target = createShip('navy', true);
    const { duel, ship, enemy } = createSide('navy', 'olive', () => null);
    // The copy learns of a burst only from its command.
    duel.receive({ command: 'burst', state: captureState(own) });
    own.execute('burst', target);
    for (let i = 0; i < 40; i += 1) own.moveWeapons(target);
    own.barrier.strength = 12;
    expect(own.isBursting).toBe(true);

    duel.receive({ command: 'wait', state: captureState(own) });
    own.bullets = [];
    for (let i = 0; i < 100; i += 1) {
      own.moveWeapons(target);
      enemy.moveWeapons(ship);
      expectSameOlive(own, enemy as OliveShip);
    }
    expect(own.isBursting).toBe(false);
  });

  const ROW_SHOTS = LivingDrone.COUNT + 1;
  const BURST_SHOTS = OliveShip.BURST_ROWS * ROW_SHOTS;

  /** The actions of a burst: the command, and the last state before the first row. */
  function startBurst() {
    const own = new OliveShip(false);
    const target = createShip('navy', true);
    const start: ShipAction = { command: 'burst', state: captureState(own) };
    own.execute('burst', target);
    let linedUp = captureState(own);
    for (;;) {
      own.moveWeapons(target);
      if (own.burstRows < OliveShip.BURST_ROWS) break;
      linedUp = captureState(own);
    }
    const held: ShipAction = { command: 'wait', state: linedUp };
    return { own, target, start, held };
  }

  it('fires a burst only once, however long the opponent claims that it is about to start', () => {
    const { start, held } = startBurst();
    const { duel, enemy } = createSide('navy', 'olive', () => null);
    duel.receive(start);
    for (let i = 0; i < 300; i += 1) {
      duel.receive(held);
      duel.tick();
    }
    expect(enemy.shotCount).toBe(BURST_SHOTS);
  });

  it('calls back the drones when a late state still shows the burst that is over', () => {
    const { start, held } = startBurst();
    const { duel, enemy } = createSide('navy', 'olive', () => null);
    const olive = enemy as OliveShip;
    duel.receive(start);
    for (let i = 0; i < 200; i += 1) duel.tick();
    duel.receive(held);
    for (let i = 0; i < 200; i += 1) duel.tick();
    expect(olive.shotCount).toBe(BURST_SHOTS);
    expect(olive.drones.every(({ isStored }) => isStored)).toBe(true);
  });

  it('follows an opponent who has fired more of the burst', () => {
    const { own, target, start } = startBurst();
    const { duel, enemy } = createSide('navy', 'olive', () => null);
    const olive = enemy as OliveShip;
    duel.receive(start);
    for (let i = 0; i < 10; i += 1) own.moveWeapons(target);
    duel.receive({ command: 'wait', state: captureState(own) });
    expect([olive.burstRows, olive.burstWait]).toEqual([own.burstRows, own.burstWait]);
    for (let i = 0; i < 100; i += 1) own.moveWeapons(target);
    duel.receive({ command: 'wait', state: captureState(own) });
    expect(olive.burstRows).toBe(0);
  });

  it('shows every row of a burst while the opponent keeps giving commands', () => {
    let tick = 0;
    const a = createSide('olive', 'navy', () => {
      if (tick === 0) return 'burst';
      return (['stepLeft', 'stepRight', 'wait'] as const)[tick % 3] ?? null;
    });
    const b = createSide('navy', 'olive', () => null);
    for (; tick < 200; tick += 1) {
      a.duel.tick();
      b.duel.tick();
      for (const action of a.sent.splice(0)) b.duel.receive(action);
      expectSameOlive(a.ship as OliveShip, b.enemy as OliveShip);
    }
    expect(b.enemy.shotCount).toBe(BURST_SHOTS);
    expect((b.enemy as OliveShip).burstRows).toBe(0);
  });

  it('never sends a state of the olive ship that the server rejects', () => {
    const random = createRandom(7);
    const target = createShip('navy', true);
    const ship = new OliveShip(false);
    const commands = ['stepLeft', 'stepRight', 'drone', 'barrier', 'burst'] as const;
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
