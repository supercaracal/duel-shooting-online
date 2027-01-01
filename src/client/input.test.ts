// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RedShip, type Ship, createShip } from '../game/ship.ts';
import { PlayerInput, commandForKey, commandForPosition } from './input.ts';

describe('commandForKey', () => {
  it.each([
    ['white', 'ArrowDown', 'wait'],
    ['white', 'A', 'attack'],
    ['white', 'd', 'heavyCannon'],
    ['white', 'ArrowUp', null],
    ['red', 'ArrowUp', 'barrier'],
    ['red', 'ArrowDown', 'dodge'],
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
    ['red', 360, 470, 'dodge'],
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
  let controller: AbortController;
  let input: PlayerInput;
  beforeEach(() => {
    controller = new AbortController();
  });
  afterEach(() => controller.abort());

  const createInput = (ship: Ship) => new PlayerInput(ship, field, controller.signal);

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { cancelable: true, ...init }));

  it('forgets a discarded command, but not a held key', () => {
    input = createInput(createShip('white', false));
    press({ key: 'ArrowLeft' });
    input.discardCommand();
    expect(input.nextCommand()).toBeNull();
    press({ key: 'a' });
    input.discardCommand();
    expect(input.nextCommand()).toBe('attack');
  });

  it('returns the last command once', () => {
    input = createInput(createShip('white', false));
    press({ key: 'a' });
    press({ key: 'ArrowLeft' });
    expect(input.nextCommand()).toBe('stepLeft');
    expect(input.nextCommand()).toBeNull();
  });

  it.each([
    ['red', 'ArrowUp', 'barrier'],
    ['olive', 'ArrowUp', 'barrier'],
    ['white', 'ArrowLeft', 'stepLeft'],
    ['white', 'd', 'heavyCannon'],
  ] as const)(
    'does not repeat a command of %s that is neither a shot nor a dodge while %s is held',
    (color, key, command) => {
      input = createInput(createShip(color, false));
      press({ key });
      expect(input.nextCommand()).toBe(command);
      press({ key, repeat: true });
      expect(input.nextCommand()).toBeNull();
    },
  );

  it('leaves browser shortcuts alone', () => {
    input = createInput(createShip('white', false));
    expect(press({ key: 's', ctrlKey: true })).toBe(true);
    expect(input.nextCommand()).toBeNull();
  });

  it('does not let an unused arrow key scroll the page', () => {
    input = createInput(createShip('white', false));
    expect(press({ key: 'ArrowUp' })).toBe(false);
    expect(input.nextCommand()).toBeNull();
  });

  it('converts pointer positions to field coordinates', () => {
    input = createInput(createShip('white', false));
    field.dispatchEvent(new MouseEvent('pointerdown', { clientX: 450, clientY: 230 }));
    expect(input.nextCommand()).toBe('stepRight');
  });

  it('repeats a held fire command whenever the ship is ready, until another command', () => {
    const ship = createShip('white', false);
    input = createInput(ship);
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
    input = createInput(ship);
    press({ key: 'ArrowDown' });
    expect(input.nextCommand()).toBe('dodge');
    ship.dodgeCooldown = 3;
    expect(press({ key: 'ArrowDown', repeat: true })).toBe(false);
    expect(input.nextCommand()).toBeNull();
    ship.dodgeCooldown = 0;
    expect(input.nextCommand()).toBe('dodge');
  });

  it.each([
    ['the key is released', () => new KeyboardEvent('keyup', { key: 'S' }), document],
    ['the window loses the focus', () => new Event('blur'), window],
  ] as const)('stops repeating when %s', (_, createEvent, target) => {
    input = createInput(createShip('white', false));
    press({ key: 's' });
    input.nextCommand();
    expect(input.nextCommand()).toBe('drone');
    target.dispatchEvent(createEvent());
    expect(input.nextCommand()).toBeNull();
  });

  it('repeats while the pointer is down', () => {
    input = createInput(createShip('white', false));
    field.dispatchEvent(
      new PointerEvent('pointerdown', { clientX: 110, clientY: 10, pointerId: 1 }),
    );
    input.nextCommand();
    document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 2 }));
    expect(input.nextCommand()).toBe('attack');
    document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
    expect(input.nextCommand()).toBeNull();
  });

  it('ignores all input once aborted', () => {
    input = createInput(createShip('white', false));
    controller.abort();
    press({ key: 'a' });
    expect(input.nextCommand()).toBeNull();
  });
});
