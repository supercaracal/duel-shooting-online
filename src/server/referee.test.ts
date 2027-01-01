import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { COMMANDS, type Command } from '../game/command.ts';
import { giveCommand, moveShips } from '../game/duel.ts';
import { type Random, pick, randomBelow } from '../game/random.ts';
import { COLORS, OliveShip, type ShipColor, createShip } from '../game/ship.ts';
import { type ShipState, captureState } from '../game/sync.ts';
import { createRandom } from '../game/testing.ts';
import { parseAction, parseClientMessage } from '../shared/messages.ts';
import { Referee } from './referee.ts';

const TICK_MSEC = 16;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

const wait = (hitPoint: number) =>
  ({ command: 'wait', state: { hitPoint, left: 0, reload: 0 } }) as const;

it('does not let a ship be repaired', () => {
  const referee = new Referee('navy');
  expect([100, 60, 60, 61].map((hitPoint) => referee.isFair(wait(hitPoint)))).toEqual([
    true,
    true,
    true,
    false,
  ]);
});

const cases: [ShipColor, Command, number][] = [
  ['white', 'attack', 8],
  ['white', 'heavyCannon', 250],
  ['red', 'drone', 8],
  ['red', 'dodgeLeft', 6],
  ['navy', 'attack8', 8],
  ['olive', 'attack', 8],
  ['olive', 'burst', 250],
];

/** Gives the command once per interval for a minute, always with a ship that is ready. */
function playMinute(color: ShipColor, command: Command, ticks: number): boolean {
  const referee = new Referee(color);
  const action = { command, state: captureState(createShip(color, false)) };
  for (let tick = 0; tick < 60_000 / TICK_MSEC; tick += ticks) {
    if (!referee.isFair(action)) return false;
    vi.advanceTimersByTime(ticks * TICK_MSEC);
  }
  return true;
}

it.each(cases)('lets the %s ship use %s only as often as it can', (color, command, interval) => {
  expect(playMinute(color, command, interval)).toBe(true);
  expect(playMinute(color, command, Math.floor(interval / 2))).toBe(false);
});

it('accepts actions that arrive late and all at once', () => {
  const referee = new Referee('navy');
  const action = { command: 'attack', state: captureState(createShip('navy', false)) } as const;
  const shots = Math.floor(10_000 / (8 * TICK_MSEC));
  for (let i = 0; i < shots; i += 1) expect(referee.isFair(action)).toBe(true);
});

it('does not count commands that have no effect', () => {
  const referee = new Referee('navy');
  const state = { ...captureState(createShip('navy', false)), reload: 1 };
  for (let i = 0; i < 1000; i += 1) {
    expect(referee.isFair({ command: 'attack', state })).toBe(true);
  }
});

type Olive = NonNullable<ShipState['olive']>;

const olive = (change: Partial<Olive> = {}, drone: Partial<Olive['drones'][number]> = {}) => {
  const state = captureState(createShip('olive', false));
  if (!state.olive) throw new Error('No state of the olive ship');
  const drones = state.olive.drones.map((each) => ({ ...each, ...drone }));
  return { ...state, olive: { ...state.olive, drones, ...change } };
};

it('lets the olive ship fire only the rows of a burst that it has started', () => {
  const rows = (burstRows: number, burstWait = 0) => olive({ burstRows, burstWait });
  /** The first state is sent with the command to burst, the rest without a command. */
  const play = (command: Command, states: ShipState[]) => {
    const referee = new Referee('olive');
    return states.map((state, i) => referee.isFair({ command: i ? 'wait' : command, state }));
  };
  expect(play('wait', [rows(5)])).toEqual([false]);
  expect(play('burst', [olive(), rows(5), rows(5), rows(4, 4)])).toEqual([true, true, true, true]);
  expect(play('burst', [olive(), rows(5), rows(4, 4), rows(5)])).toEqual([true, true, true, false]);
  expect(play('burst', [olive(), rows(4, 4), rows(4, 4)])).toEqual([true, true, false]);
  const inPlace = olive({ burstRows: 5 }, { phase: 'bursting', isOnStation: true });
  expect(play('burst', [olive(), rows(5), inPlace])).toEqual([true, true, false]);
});

it('lets the drones of the olive ship shoot only when told to', () => {
  const play = (command: Command, states: ShipState[]) => {
    const referee = new Referee('olive');
    return states.map((state) => referee.isFair({ command, state }));
  };
  const aiming = (shotDelay: number, ammo = 5) =>
    olive({}, { phase: 'attacking', shotDelay, ammo });
  expect(play('wait', [olive(), aiming(3)])).toEqual([true, false]);
  expect(play('drone', [olive(), aiming(3), aiming(1)])).toEqual([true, true, true]);
  expect(play('drone', [olive(), aiming(3), aiming(3)])).toEqual([true, true, false]);
  expect(play('drone', [olive(), aiming(3, 4), aiming(1, 5)])).toEqual([true, true, false]);
  const attacking = (ammo: number) => olive({}, { phase: 'attacking', ammo });
  expect(play('wait', [attacking(1), attacking(5)])).toEqual([true, false]);
});

it('accepts drones that were refilled in a burst and are on their way back', () => {
  const ship = new OliveShip(false);
  const target = createShip('white', true);
  const run = (ticks: number) => {
    for (let i = 0; i < ticks; i += 1) moveShips(ship, target);
  };
  giveCommand(ship, target, 'drone');
  run(80);
  giveCommand(ship, target, 'drone');
  run(20);
  const referee = new Referee('olive');
  const before = captureState(ship);
  expect(before.olive?.drones.map(({ ammo }) => ammo)).toEqual([4, 4, 4, 4]);
  expect(referee.isFair({ command: 'burst', state: before })).toBe(true);
  giveCommand(ship, target, 'burst');
  // The next command comes only after the burst.
  while (ship.burstCooldown === 0 || ship.isBursting) run(1);
  run(1);
  const after = captureState(ship);
  expect(after.olive?.drones.map(({ phase, ammo }) => [phase, ammo])).toContainEqual([
    'returning',
    5,
  ]);
  expect(referee.isFair({ command: 'wait', state: after })).toBe(true);
});

it('refills the drones of the red ship only once they are used up', () => {
  const ship = createShip('red', false);
  const target = createShip('white', true);
  for (let i = 0; i < 2; i += 1) {
    ship.reload = 0;
    ship.execute('drone', target);
  }
  ship.reload = 0;
  const state = captureState(ship);
  const withAmmo = (droneAmmo: number) => {
    if (!state.red) throw new Error('No state of the red ship');
    return { ...state, red: { ...state.red, droneAmmo } };
  };
  const play = (command: Command, ammo: number[]) => {
    const referee = new Referee('red');
    return ammo.map((each) => referee.isFair({ command, state: withAmmo(each) }));
  };
  expect(play('wait', [3, 5])).toEqual([true, false]);
  expect(play('drone', [5, 5])).toEqual([true, false]);
  expect(play('drone', [1, 5])).toEqual([true, true]);
  expect(play('wait', [0, 5])).toEqual([true, true]);
  const refills = Array.from({ length: 20 }, () => [0, 5]).flat();
  expect(play('wait', refills)).toContain(false);
});

/** Picks what to do next: single commands, the same one over and over, or nothing for a while. */
function createPilot(random: Random): () => Command | null {
  let next = (): Command | null => null;
  let ticks = 0;
  return () => {
    if (ticks === 0) {
      ticks = 1 + randomBelow(random, 100);
      const command = pick(random, COMMANDS);
      const interval = 1 + randomBelow(random, 12);
      const kind = randomBelow(random, 4);
      if (kind === 0) next = () => pick(random, COMMANDS);
      if (kind === 1) next = () => (ticks % interval === 0 ? command : null);
      if (kind === 2) next = () => command;
      // One command, then a long silence, in which things happen by themselves.
      if (kind === 3) {
        ticks += 200;
        const start = ticks - 1;
        next = () => (ticks === start ? command : null);
      }
    }
    ticks -= 1;
    return next();
  };
}

it.each(COLORS)(
  'accepts whatever an honest %s ship sends',
  (color) => {
    const random = createRandom(1 + COLORS.indexOf(color));
    let rejected: unknown;
    for (let duel = 0; duel < 200 && !rejected; duel += 1) {
      const ship = createShip(color, false);
      const enemy = createShip(pick(random, COLORS), true);
      const [pilot, foe] = [createPilot(random), createPilot(random)];
      const referee = new Referee(color);
      // As OnlineDuel does it.
      for (let tick = 0; tick < 2000 && !rejected; tick += 1) {
        vi.advanceTimersByTime(TICK_MSEC);
        moveShips(ship, enemy);
        if (ship.hitPoint === 0 || enemy.hitPoint === 0) break;
        const command = pilot();
        if (command) {
          const state = captureState(ship);
          const json = JSON.stringify({ type: 'action', action: { command, state } });
          const message = parseClientMessage(json);
          const action = message?.type === 'action' ? parseAction(message.action, color) : null;
          if (!action || !referee.isFair(action)) rejected = { duel, tick, command, state };
          giveCommand(ship, enemy, command);
        }
        giveCommand(enemy, ship, foe());
      }
    }
    expect(rejected).toBeUndefined();
  },
  120_000,
);
