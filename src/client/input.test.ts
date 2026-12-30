// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { RedShip, createShip } from '../game/ship.ts';
import { PlayerInput, commandForKey, commandForPosition } from './input.ts';

describe('commandForKey', () => {
  it.each([
    ['white', 'ArrowDown', 'wait'],
    ['white', 'A', 'attack'],
    ['white', 'd', 'heavyCannon'],
    ['white', 'ArrowUp', null],
    ['red', 'ArrowUp', 'barrier'],
    ['red', 'ArrowDown', 'avoid'],
    ['red', 'd', null],
    ['navy', 'ArrowUp', 'attack'],
    ['navy', 'a', 'attack1'],
    ['navy', 'v', 'attack8'],
    ['navy', 'm', null],
    ['olive', 'ArrowUp', 'barrier'],
    ['olive', 'ArrowDown', 'wait'],
    ['olive', 'd', 'burst'],
    ['white', 'constructor', null],
  ] as const)('%s: %s is %s', (color, key, command) => {
    expect(commandForKey(color, key)).toBe(command);
  });
});

describe('commandForPosition', () => {
  it.each([
    ['white', 10, 10, 'attack'],
    ['white', 360, 10, 'drone'],
    ['white', 360, 470, 'wait'],
    ['red', 700, 10, 'barrier'],
    ['red', 360, 470, 'avoid'],
    ['navy', 700, 10, 'stepRight'],
    ['olive', 700, 10, 'burst'],
    ['olive', 360, 470, 'barrier'],
    ['navy', 777, 10, null],
    ['navy', 10, -1, null],
  ] as const)('%s at (%i, %i) is %s', (color, x, y, command) => {
    expect(commandForPosition(color, x, y)).toBe(command);
  });
});

describe('PlayerInput', () => {
  const field = document.createElement('div');
  // Displayed at half size, 100px from the left.
  field.getBoundingClientRect = () => new DOMRect(100, 0, 388, 240);
  let input: PlayerInput;
  afterEach(() => input.stop());

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));

  it('forgets a discarded command, but not a held key', () => {
    input = new PlayerInput(createShip('white', false), field);
    press({ key: 'ArrowLeft' });
    input.discardCommand();
    expect(input.nextCommand()).toBeNull();
    press({ key: 'a' });
    input.discardCommand();
    expect(input.nextCommand()).toBe('attack');
  });

  it('returns the last command once', () => {
    input = new PlayerInput(createShip('white', false), field);
    press({ key: 'a' });
    press({ key: 'ArrowLeft' });
    expect(input.nextCommand()).toBe('stepLeft');
    expect(input.nextCommand()).toBeNull();
  });

  it.each([
    ['red', 'ArrowUp', 'barrier'],
    ['olive', 'ArrowUp', 'barrier'],
  ] as const)(
    'does not switch the barrier of %s on and off while the key is held',
    (color, key, command) => {
      input = new PlayerInput(createShip(color, false), field);
      press({ key });
      expect(input.nextCommand()).toBe(command);
      press({ key, repeat: true });
      expect(input.nextCommand()).toBeNull();
    },
  );

  it('leaves browser shortcuts alone', () => {
    input = new PlayerInput(createShip('white', false), field);
    expect(press({ key: 's', ctrlKey: true })).toBe(true);
    expect(input.nextCommand()).toBeNull();
  });

  it('does not let an unused arrow key scroll the page', () => {
    input = new PlayerInput(createShip('white', false), field);
    expect(press({ key: 'ArrowUp' })).toBe(false);
    expect(input.nextCommand()).toBeNull();
  });

  it('converts pointer positions to field coordinates', () => {
    input = new PlayerInput(createShip('white', false), field);
    field.dispatchEvent(new MouseEvent('pointerdown', { clientX: 450, clientY: 230 }));
    expect(input.nextCommand()).toBe('stepRight');
  });

  it('repeats a held fire command whenever the ship is ready, until another command', () => {
    const ship = createShip('white', false);
    input = new PlayerInput(ship, field);
    press({ key: 'a' });
    expect(input.nextCommand()).toBe('attack');
    ship.reload = 3;
    expect(press({ key: 'a', repeat: true })).toBe(false);
    expect(input.nextCommand()).toBeNull();
    ship.reload = 0;
    expect(input.nextCommand()).toBe('attack');
    press({ key: 'ArrowLeft' });
    expect(input.nextCommand()).toBe('stepLeft');
    expect(input.nextCommand()).toBeNull();
  });

  it('repeats a held dodge only when the ship can dodge again', () => {
    const ship = new RedShip(false);
    input = new PlayerInput(ship, field);
    press({ key: 'ArrowDown' });
    expect(input.nextCommand()).toBe('avoid');
    ship.dodgeCooldown = 3;
    expect(press({ key: 'ArrowDown', repeat: true })).toBe(false);
    expect(input.nextCommand()).toBeNull();
    ship.dodgeCooldown = 0;
    expect(input.nextCommand()).toBe('avoid');
  });

  it.each([
    ['the key is released', () => new KeyboardEvent('keyup', { key: 'S' }), document],
    ['the window loses the focus', () => new Event('blur'), window],
  ] as const)('stops repeating when %s', (_, createEvent, target) => {
    input = new PlayerInput(createShip('white', false), field);
    press({ key: 's' });
    input.nextCommand();
    expect(input.nextCommand()).toBe('drone');
    target.dispatchEvent(createEvent());
    expect(input.nextCommand()).toBeNull();
  });

  it('repeats while the pointer is down', () => {
    input = new PlayerInput(createShip('white', false), field);
    field.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 110, clientY: 10, pointerId: 1 }),
    );
    input.nextCommand();
    document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2 }));
    expect(input.nextCommand()).toBe('attack');
    document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    expect(input.nextCommand()).toBeNull();
  });

  it('ignores all input once stopped', () => {
    input = new PlayerInput(createShip('white', false), field);
    input.stop();
    press({ key: 'a' });
    expect(input.nextCommand()).toBeNull();
  });
});
