// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ship } from '../game/ship.ts';
import { startLocalGame } from './local-game.ts';

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom implements neither of these.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Element.prototype.animate = () => new EventTarget() as Animation;
  document.body.innerHTML = '<div><div id="field"></div></div>';
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('pauses and resumes the demo with Escape', () => {
  // Without the clock, which keeps running during a pause.
  const readField = () =>
    [...document.querySelectorAll('#field > :not(#clock)')].map((el) => el.textContent).join();
  const pressEscape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

  startLocalGame('demo');
  vi.advanceTimersByTime(3500);
  pressEscape();
  const paused = readField();
  expect(paused).toContain('Paused');
  vi.advanceTimersByTime(2000);
  // Includes the elapsed seconds.
  expect(readField()).toBe(paused);

  pressEscape();
  const resumed = readField();
  expect(resumed).not.toContain('Paused');
  vi.advanceTimersByTime(2000);
  expect(readField()).not.toBe(resumed);
});

describe('the rating', () => {
  const readField = () => document.querySelector('#field')?.textContent;

  /** Leaves both ships with a single hit point after many shots, so that the duel ends soon. */
  const weakenShips = () => {
    const { move } = Ship.prototype;
    vi.spyOn(Ship.prototype, 'move').mockImplementation(function (this: Ship) {
      if (this.hitPoint > 1) {
        this.hitPoint = 1;
        this.shotCount += 500;
      }
      move.call(this);
    });
  };

  /** Plays until the outcome is shown. Holds the attack key where a player is needed. */
  const playDuel = (mode: 'demo' | 'offline' | 'training') => {
    weakenShips();
    startLocalGame(mode);
    // Chooses the first ship. The demo has no such buttons.
    document.querySelector<HTMLButtonElement>('#field button')?.click();
    vi.advanceTimersByTime(3500);
    expect(readField()).not.toContain('Rank');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
    for (let i = 0; i < 600 && !readField()?.includes('You '); i += 1) vi.advanceTimersByTime(100);
    expect(readField()).toMatch(/You (win|lose)\./);
  };

  it.each(['demo', 'offline'] as const)('is shown with the outcome in the %s mode', (mode) => {
    playDuel(mode);
    expect(readField()).toMatch(
      /Rank [A-E]Score \d+Accuracy \d+% \/ Evasion \d+%Shots \d+ \/ Enemy shots \d+/,
    );
  });

  it('is not shown in the training mode', () => {
    playDuel('training');
    expect(readField()).not.toContain('Rank');
  });
});
