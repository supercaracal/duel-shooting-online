// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Ship } from '../game/ship.ts';
import { createRandom } from '../game/testing.ts';
import { startLocalGame } from './local-game.ts';

beforeEach(() => {
  vi.useFakeTimers();
  // The same duels every time. Otherwise, a ship may dodge for longer than a test waits.
  vi.spyOn(Math, 'random').mockImplementation(createRandom(12345));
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

  startLocalGame('demo', vi.fn());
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
    startLocalGame(mode, vi.fn());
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

describe('quitting', () => {
  let quit: () => void;
  let field: HTMLElement;
  let original: Element;

  const start = (mode: Parameters<typeof startLocalGame>[0]) => {
    field = document.querySelector<HTMLElement>('#field') as HTMLElement;
    original = document.createElement('h1');
    field.append(original);
    quit = startLocalGame(mode, vi.fn());
  };

  /** Nothing may appear later, either. */
  const expectNothingLeft = () => {
    expect([...field.children]).toEqual([original]);
    // The afterimages of a dodge remove themselves.
    vi.advanceTimersByTime(300);
    expect(vi.getTimerCount()).toBe(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect([...field.children]).toEqual([original]);
  };

  it.each(['demo', 'offline', 'training'] as const)('stops the %s mode at the start', (mode) => {
    start(mode);
    quit();
    expectNothingLeft();
  });

  it.each([1000, 5000])('stops a duel after %i ms', (msec) => {
    start('offline');
    document.querySelector<HTMLButtonElement>('#field button')?.click();
    vi.advanceTimersByTime(msec);
    quit();
    expectNothingLeft();
  });

  it('stops a paused duel', () => {
    start('demo');
    vi.advanceTimersByTime(5000);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(field.textContent).toContain('Paused');
    quit();
    expectNothingLeft();
  });

  it('does not start the next duel of the demo when the blackout ends', () => {
    const { move } = Ship.prototype;
    vi.spyOn(Ship.prototype, 'move').mockImplementation(function (this: Ship) {
      this.hitPoint = Math.min(this.hitPoint, 1);
      move.call(this);
    });
    const animations: EventTarget[] = [];
    Element.prototype.animate = () => {
      const animation = new EventTarget() as Animation;
      animations.push(animation);
      return animation;
    };
    start('demo');
    for (let i = 0; i < 1200 && !field.textContent?.includes('You '); i += 1) {
      vi.advanceTimersByTime(100);
    }
    expect(field.textContent).toMatch(/You (win|lose)\./);
    vi.advanceTimersByTime(5000);
    const blackout = animations.at(-1);
    quit();
    blackout?.dispatchEvent(new Event('finish'));
    expectNothingLeft();
  });
});

describe('leaving with Escape', () => {
  const onExit = vi.fn();
  const pressEscape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  beforeEach(() => onExit.mockClear());

  it('goes back from the choice of a ship', () => {
    const quit = startLocalGame('offline', onExit);
    pressEscape();
    expect(onExit).toHaveBeenCalledOnce();
    quit();
  });

  it('asks first during the opening and the duel', () => {
    const quit = startLocalGame('demo', onExit);
    pressEscape();
    expect(document.querySelector('#field')?.textContent).toContain('Paused');
    vi.advanceTimersByTime(5000);
    expect(onExit).not.toHaveBeenCalled();
    const buttons = [...document.querySelectorAll<HTMLButtonElement>('#field button')];
    buttons.find(({ textContent }) => textContent === 'Menu')?.click();
    expect(onExit).toHaveBeenCalledOnce();
    quit();
  });
});
