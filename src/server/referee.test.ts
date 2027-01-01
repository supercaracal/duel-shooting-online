import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Command } from '../game/command.ts';
import { type ShipColor, createShip } from '../game/ship.ts';
import { captureState } from '../game/sync.ts';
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
