// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { PlayerInput, commandForKey, commandForPosition } from './input.ts';

describe('commandForKey', () => {
  it.each([
    ['white', 'ArrowDown', 'wait'],
    ['white', 'M', 'megaCannon'],
    ['red', 'n', 'avoid'],
    ['navy', 'v', 'attack8'],
    ['navy', 'm', null],
    ['white', 'constructor', null],
  ] as const)('%s: %s is %s', (color, key, command) => {
    expect(commandForKey(color, key)).toBe(command);
  });
});

describe('commandForPosition', () => {
  it.each([
    ['white', 10, 10, 'funnel'],
    ['white', 360, 470, 'wait'],
    ['red', 700, 10, 'barrier'],
    ['navy', 700, 10, 'stepRight'],
    ['navy', 721, 10, null],
    ['navy', 10, -1, null],
  ] as const)('%s at (%i, %i) is %s', (color, x, y, command) => {
    expect(commandForPosition(color, x, y)).toBe(command);
  });
});

describe('PlayerInput', () => {
  const field = document.createElement('div');
  // Displayed at half size, 100px from the left.
  field.getBoundingClientRect = () => new DOMRect(100, 0, 360, 240);
  let input: PlayerInput;
  afterEach(() => input.stop());

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));

  it('returns the last command once', () => {
    input = new PlayerInput('white', field);
    press({ key: 'ArrowLeft' });
    press({ key: 'ArrowUp' });
    expect(input.nextCommand()).toBe('attack');
    expect(input.nextCommand()).toBeNull();
  });

  it('leaves browser shortcuts alone', () => {
    input = new PlayerInput('white', field);
    expect(press({ key: 'f', ctrlKey: true })).toBe(true);
    expect(input.nextCommand()).toBeNull();
  });

  it('converts pointer positions to field coordinates', () => {
    input = new PlayerInput('white', field);
    field.dispatchEvent(new MouseEvent('pointerdown', { clientX: 450, clientY: 230 }));
    expect(input.nextCommand()).toBe('stepRight');
  });

  it('ignores everything after it stopped', () => {
    input = new PlayerInput('white', field);
    input.stop();
    press({ key: 'ArrowUp' });
    expect(input.nextCommand()).toBeNull();
  });
});
