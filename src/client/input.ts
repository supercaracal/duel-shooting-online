import type { Command, Pilot } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import type { ShipColor } from '../game/ship.ts';

type Row = readonly [left: Command, center: Command, right: Command];
interface Controls {
  keys: Readonly<Record<string, Command>>;
  /** Commands for the upper and lower halves of the field, each divided into three. */
  areas: { upper: Row; lower: Row };
}

const COMMON_KEYS = {
  arrowright: 'stepRight',
  arrowleft: 'stepLeft',
  arrowup: 'attack',
} as const;

const CONTROLS: Readonly<Record<ShipColor, Controls>> = {
  white: {
    keys: { ...COMMON_KEYS, arrowdown: 'wait', f: 'funnel', m: 'megaCannon' },
    areas: {
      upper: ['funnel', 'attack', 'megaCannon'],
      lower: ['stepLeft', 'wait', 'stepRight'],
    },
  },
  red: {
    keys: { ...COMMON_KEYS, i: 'barrier', f: 'funnel', n: 'avoid' },
    areas: {
      upper: ['funnel', 'attack', 'barrier'],
      lower: ['stepLeft', 'avoid', 'stepRight'],
    },
  },
  navy: {
    keys: {
      ...COMMON_KEYS,
      a: 'attack1',
      s: 'attack2',
      d: 'attack3',
      f: 'attack4',
      z: 'attack5',
      x: 'attack6',
      c: 'attack7',
      v: 'attack8',
    },
    areas: {
      upper: ['stepLeft', 'attack', 'stepRight'],
      lower: ['stepLeft', 'attack', 'stepRight'],
    },
  },
};

export function commandForKey(color: ShipColor, key: string): Command | null {
  const { keys } = CONTROLS[color];
  const name = key.toLowerCase();
  return Object.hasOwn(keys, name) ? (keys[name] ?? null) : null;
}

/** The position is in field coordinates. */
export function commandForPosition(color: ShipColor, x: number, y: number): Command | null {
  if (x < 0 || x >= FIELD_WIDTH || y < 0 || y >= FIELD_HEIGHT) return null;
  const { upper, lower } = CONTROLS[color].areas;
  return (y < FIELD_HEIGHT / 2 ? upper : lower)[Math.floor(x / (FIELD_WIDTH / 3))] ?? null;
}

/** Keyboard, mouse and touch. Only the last command before each tick takes effect. */
export class PlayerInput implements Pilot {
  readonly #color: ShipColor;
  readonly #field: HTMLElement;
  readonly #listeners = new AbortController();
  #command: Command | null = null;

  constructor(color: ShipColor, field: HTMLElement) {
    this.#color = color;
    this.#field = field;
    const { signal } = this.#listeners;
    document.addEventListener('keydown', (event) => this.#onKeyDown(event), { signal });
    field.addEventListener('pointerdown', (event) => this.#onPointerDown(event), { signal });
  }

  nextCommand(): Command | null {
    const command = this.#command;
    this.#command = null;
    return command;
  }

  stop(): void {
    this.#listeners.abort();
  }

  #onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Typing a chat message must not move the ship.
    if (event.target instanceof HTMLInputElement) return;
    this.#accept(event, commandForKey(this.#color, event.key));
  }

  #onPointerDown(event: PointerEvent): void {
    const { left, top, width } = this.#field.getBoundingClientRect();
    const scale = width / FIELD_WIDTH;
    const x = (event.clientX - left) / scale;
    const y = (event.clientY - top) / scale;
    this.#accept(event, commandForPosition(this.#color, x, y));
  }

  #accept(event: Event, command: Command | null): void {
    if (!command) return;
    this.#command = command;
    event.preventDefault();
  }
}
