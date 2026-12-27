import { describe, expect, it } from 'vitest';
import { createShip } from '../game/ship.ts';
import { captureState } from '../game/sync.ts';
import { MAX_CHAT_LENGTH, parseAction, parseChat } from './messages.ts';

describe('parseAction', () => {
  it.each(['white', 'red', 'navy', 'olive'] as const)('accepts what the %s ship sends', (color) => {
    const ship = createShip(color, false);
    if (color === 'red') ship.execute('funnel', createShip('white', true));
    const action = { command: 'attack', state: captureState(ship) };
    expect(parseAction(action, color)).toEqual(action);
  });

  const state = { hitPoint: 100, left: 0, reload: 0 };
  const barrier = { isActive: false, height: 20, isBroken: false };
  const funnel = { top: 100, left: 100, centerLeft: 100, theta: 0 };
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
    [
      'no barrier',
      { command: 'attack', state: { ...state, red: { funnels: [], dodgeCooldown: 0 } } },
      'red',
    ],
    [
      'a barrier that is neither broken nor whole',
      {
        command: 'attack',
        state: {
          ...state,
          red: { barrier: { isActive: false, height: 20 }, funnels: [], dodgeCooldown: 0 },
        },
      },
      'red',
    ],
    [
      'too many funnels',
      {
        command: 'attack',
        state: { ...state, red: { barrier, funnels: Array(3).fill(funnel), dodgeCooldown: 0 } },
      },
      'red',
    ],
    [
      'a broken funnel',
      {
        command: 'attack',
        state: { ...state, red: { barrier, funnels: [null], dodgeCooldown: 0 } },
      },
      'red',
    ],
    [
      'no dodge cooldown',
      { command: 'attack', state: { ...state, red: { barrier, funnels: [] } } },
      'red',
    ],
    [
      'too long a dodge cooldown',
      { command: 'attack', state: { ...state, red: { barrier, funnels: [], dodgeCooldown: 7 } } },
      'red',
    ],
  ] as const)('rejects %s', (_, data, color) => {
    expect(parseAction(data, color)).toBeNull();
  });

  const olive = captureState(createShip('olive', false)).olive;
  const [living] = olive?.funnels ?? [];
  const withFunnel = (change: object) => ({
    ...olive,
    funnels: [{ ...living, ...change }, living, living, living],
  });
  it.each([
    ['nothing', undefined],
    ['no barrier', { ...olive, barrier: undefined }],
    ['too strong a barrier', { ...olive, barrier: { ...olive?.barrier, strength: 41 } }],
    ['too few funnels', { ...olive, funnels: [living] }],
    ['too long a cooldown', { ...olive, burstCooldown: 251 }],
    ['too many rows', { ...olive, burstRows: 6 }],
    ['half a row', { ...olive, burstRows: 0.5 }],
    ['an unknown phase', withFunnel({ phase: 'toString' })],
    ['a funnel far away', withFunnel({ left: 1000 })],
    ['a funnel without a speed', withFunnel({ speedX: null })],
    ['too much ammo', withFunnel({ ammo: 6 })],
    ['no shot delay', withFunnel({ shotDelay: undefined })],
    ['HTML', withFunnel({ angle: '<b>0</b>' })],
  ])('rejects %s from Olive Tank', (_, changed) => {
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
