import { describe, expect, it } from 'vitest';
import { createShip } from '../game/ship.ts';
import { captureState } from '../game/sync.ts';
import { MAX_CHAT_LENGTH, parseAction, parseChat } from './messages.ts';

describe('parseAction', () => {
  it.each(['white', 'red', 'navy', 'olive'] as const)('accepts what the %s ship sends', (color) => {
    const ship = createShip(color, false);
    if (color === 'red') ship.execute('drone', createShip('white', true));
    const action = { command: 'attack', state: captureState(ship) };
    expect(parseAction(action, color)).toEqual(action);
  });

  const state = { hitPoint: 100, left: 0, reload: 0 };
  const barrier = { isActive: false, height: 20, isBroken: false };
  const drone = { top: 300, left: 100, centerLeft: 100, theta: 0 };
  it.each([
    ['nothing', undefined, 'navy'],
    ['null', null, 'navy'],
    ['no state', { command: 'attack' }, 'navy'],
    ['an unknown command', { command: 'toString', state }, 'navy'],
    ['HTML', { command: 'attack', state: { ...state, hitPoint: '<b>1</b>' } }, 'navy'],
    ['NaN', { command: 'attack', state: { ...state, left: NaN } }, 'navy'],
    ['too many hit points', { command: 'attack', state: { ...state, hitPoint: 101 } }, 'navy'],
    ['no reload', { command: 'attack', state: { hitPoint: 100, left: 0 } }, 'navy'],
    ['no cooldown', { command: 'attack', state }, 'white'],
  ] as const)('rejects %s', (_, data, color) => {
    expect(parseAction(data, color)).toBeNull();
  });

  const red = { barrier, drones: [drone], dodgeCooldown: 0, droneAmmo: 5, droneCooldown: 0 };
  const parseRed = (change: object) =>
    parseAction({ command: 'attack', state: { ...state, red: { ...red, ...change } } }, 'red');

  it('accepts a sound state of the red ship', () => {
    expect(parseRed({})).not.toBeNull();
  });

  it.each([
    ['no barrier', { barrier: undefined }],
    ['a barrier that is neither broken nor whole', { barrier: { isActive: false, height: 20 } }],
    ['too many drones', { drones: Array(3).fill(drone) }],
    ['a broken drone', { drones: [null] }],
    ['no dodge cooldown', { dodgeCooldown: undefined }],
    ['too long a dodge cooldown', { dodgeCooldown: 7 }],
    ['no drone ammo', { droneAmmo: undefined }],
    ['too much drone ammo', { droneAmmo: 6 }],
    ['a fraction of drone ammo', { droneAmmo: 0.5 }],
    ['no drone cooldown', { droneCooldown: undefined }],
    ['too long a drone cooldown', { droneCooldown: 126 }],
    ['a drone in front of the opponent', { drones: [{ ...drone, top: 130 }] }],
    ['a drone below where it is released', { drones: [{ ...drone, top: 391 }] }],
    ['a drone away from its circle', { drones: [{ ...drone, left: 171 }] }],
  ])('rejects %s of the red ship', (_, change) => {
    expect(parseRed(change)).toBeNull();
  });

  const olive = captureState(createShip('olive', false)).olive;
  const [living] = olive?.drones ?? [];
  const withDrone = (change: object) => ({
    ...olive,
    drones: [{ ...living, ...change }, living, living, living],
  });
  it.each([
    ['nothing', undefined],
    ['no barrier', { ...olive, barrier: undefined }],
    ['too strong a barrier', { ...olive, barrier: { ...olive?.barrier, strength: 41 } }],
    ['too few drones', { ...olive, drones: [living] }],
    ['too long a cooldown', { ...olive, burstCooldown: 251 }],
    ['too many rows', { ...olive, burstRows: 6 }],
    ['half a row', { ...olive, burstRows: 0.5 }],
    ['an unknown phase', withDrone({ phase: 'toString' })],
    ['a drone far away', withDrone({ left: 1000 })],
    ['a drone without a speed', withDrone({ speedX: null })],
    ['too much ammo', withDrone({ ammo: 6 })],
    ['no shot delay', withDrone({ shotDelay: undefined })],
    ['a shot delay that has run out', withDrone({ shotDelay: 0 })],
    ['a drone near the opponent', withDrone({ phase: 'bursting', top: 100, left: 100 })],
    ['a drone that has left the ship but is nowhere', withDrone({ phase: 'attacking' })],
    ['a stored drone on station', withDrone({ isOnStation: true })],
    ['HTML', withDrone({ angle: '<b>0</b>' })],
  ])('rejects %s from the olive ship', (_, changed) => {
    const action = (value: unknown) => ({ command: 'wait', state: { ...state, olive: value } });
    expect(parseAction(action(olive), 'olive')).toEqual(action(olive));
    expect(parseAction(action(changed), 'olive')).toBeNull();
  });

  it('drops unknown fields', () => {
    const data = { command: 'wait', state: { ...state, extra: 1 }, extra: 1 };
    expect(parseAction(data, 'navy')).toEqual({ command: 'wait', state });
  });
});

it('trims and truncates chat messages', () => {
  expect(parseChat('  hi ')).toBe('hi');
  expect(parseChat('a'.repeat(1000))).toHaveLength(MAX_CHAT_LENGTH);
  expect(parseChat('   ')).toBeNull();
  expect(parseChat({ toString: 'x' })).toBeNull();
});
