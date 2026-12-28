import { type Command, type Pilot, isDodge, isFire, isToggle } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import type { Ship, ShipColor } from '../game/ship.ts';

type Row = readonly [left: Command, center: Command, right: Command];
interface Controls {
  keys: Readonly<Record<string, Command>>;
  /** Commands for the upper and lower halves of the field, each divided into three. */
  areas: { upper: Row; lower: Row };
}

const STEP_KEYS = {
  arrowright: 'stepRight',
  arrowleft: 'stepLeft',
} as const;

const CONTROLS: Readonly<Record<ShipColor, Controls>> = {
  white: {
    keys: { ...STEP_KEYS, arrowdown: 'wait', a: 'attack', s: 'funnel', d: 'megaCannon' },
    areas: {
      upper: ['attack', 'funnel', 'megaCannon'],
      lower: ['stepLeft', 'wait', 'stepRight'],
    },
  },
  red: {
    keys: { ...STEP_KEYS, arrowup: 'barrier', arrowdown: 'avoid', a: 'attack', s: 'funnel' },
    areas: {
      upper: ['attack', 'funnel', 'barrier'],
      lower: ['stepLeft', 'avoid', 'stepRight'],
    },
  },
  olive: {
    keys: {
      ...STEP_KEYS,
      arrowup: 'barrier',
      arrowdown: 'wait',
      a: 'attack',
      s: 'funnel',
      d: 'fullBurst',
    },
    areas: {
      upper: ['attack', 'funnel', 'fullBurst'],
      lower: ['stepLeft', 'barrier', 'stepRight'],
    },
  },
  navy: {
    keys: {
      ...STEP_KEYS,
      arrowup: 'attack',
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

const isRepeatable = (command: Command): boolean => isFire(command) || isDodge(command);

/**
 * Keyboard, mouse and touch. Only the last command before each tick takes effect.
 * Holding a fire or dodge command repeats it as fast as the ship allows, until another command is
 * given.
 */
export class PlayerInput implements Pilot {
  readonly #ship: Ship;
  readonly #field: HTMLElement;
  readonly #listeners = new AbortController();
  #command: Command | null = null;
  /** The source is a key name or a pointer ID. */
  #held: { command: Command; source: string | number } | null = null;

  constructor(ship: Ship, field: HTMLElement) {
    this.#ship = ship;
    this.#field = field;
    const { signal } = this.#listeners;
    document.addEventListener('keydown', (event) => this.#onKeyDown(event), { signal });
    field.addEventListener('pointerdown', (event) => this.#onPointerDown(event), { signal });
    document.addEventListener('keyup', ({ key }) => this.#release(key.toLowerCase()), { signal });
    for (const type of ['pointerup', 'pointercancel'] as const) {
      document.addEventListener(type, ({ pointerId }) => this.#release(pointerId), { signal });
    }
    // No keyup arrives once the window has lost the focus.
    window.addEventListener('blur', () => (this.#held = null), { signal });
  }

  nextCommand(): Command | null {
    const command = this.#command;
    this.#command = null;
    if (command) return command;
    return this.#held && this.#ship.isReady(this.#held.command) ? this.#held.command : null;
  }

  /** Forgets a command that was given while the duel was paused. */
  discardCommand(): void {
    this.#command = null;
  }

  stop(): void {
    this.#listeners.abort();
  }

  #onKeyDown(event: KeyboardEvent): void {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Typing a chat message must not move the ship.
    if (event.target instanceof HTMLInputElement) return;
    const command = commandForKey(this.#ship.color, event.key);
    // An arrow key that the ship does not use must not scroll the page.
    if (!command && event.key.startsWith('Arrow')) event.preventDefault();
    if (event.repeat && command && (isRepeatable(command) || isToggle(command))) {
      // Held keys are repeated here instead, if at all, at the same rate for everyone.
      event.preventDefault();
      return;
    }
    this.#accept(event, command, event.key.toLowerCase());
  }

  #onPointerDown(event: PointerEvent): void {
    const { left, top, width } = this.#field.getBoundingClientRect();
    const scale = width / FIELD_WIDTH;
    const x = (event.clientX - left) / scale;
    const y = (event.clientY - top) / scale;
    this.#accept(event, commandForPosition(this.#ship.color, x, y), event.pointerId);
  }

  #accept(event: Event, command: Command | null, source: string | number): void {
    if (!command) return;
    this.#command = command;
    this.#held = isRepeatable(command) ? { command, source } : null;
    event.preventDefault();
  }

  #release(source: string | number): void {
    if (this.#held?.source === source) this.#held = null;
  }
}
