import type { Command, Pilot } from './command.ts';
import { Duel, type Outcome } from './duel.ts';
import { type ShipColor, type ShipEventListener, createShip } from './ship.ts';

/** What a player decides for one turn. The game waits for both players between turns. */
export interface Turn {
  /** Steps of 10px. Negative is left and positive is right, seen from the pilot. */
  move: number;
  /** Repeated from the end of the move to the end of the turn, like a key held down. */
  action: Command;
  /** Shown to the audience. */
  reason: string;
  /** How long the player took to decide. */
  msec: number;
}

export interface Side {
  name: string;
  color: ShipColor;
}

/** Enough to run the same duel again, because the ships themselves have no randomness. */
export interface Replay {
  ticksPerTurn: number;
  ship: Side;
  enemy: Side;
  turns: { ship: Turn; enemy: Turn }[];
}

/** Carries out one turn at a time. */
class TurnPilot implements Pilot {
  #commands: (Command | null)[] = [];

  setTurn({ move, action }: Turn, ticksPerTurn: number): void {
    const steps = Math.min(Math.abs(move), ticksPerTurn);
    this.#commands = Array.from({ length: ticksPerTurn }, (_, tick) => {
      if (tick < steps) return move < 0 ? 'stepLeft' : 'stepRight';
      // Repeating a jump would send the ship across the field.
      return action === 'avoid' && tick > steps ? null : action;
    });
  }

  nextCommand(): Command | null {
    return this.#commands.shift() ?? null;
  }
}

/** A duel that advances turn by turn, both when it is played and when it is replayed. */
export class TurnDuel {
  readonly duel: Duel;
  readonly #ticksPerTurn: number;
  readonly #pilots = { ship: new TurnPilot(), enemy: new TurnPilot() };
  #ticks = 0;

  constructor(
    { ship, enemy, ticksPerTurn }: Pick<Replay, 'ship' | 'enemy' | 'ticksPerTurn'>,
    listener?: ShipEventListener,
  ) {
    this.#ticksPerTurn = ticksPerTurn;
    const ships = {
      ship: createShip(ship.color, false, listener),
      enemy: createShip(enemy.color, true, listener),
    };
    this.duel = new Duel(ships, this.#pilots);
  }

  get ticks(): number {
    return this.#ticks;
  }

  /** Index of the turn that the next tick belongs to. */
  get turnIndex(): number {
    return Math.floor(this.#ticks / this.#ticksPerTurn);
  }

  /** Advances by one tick. The turn is only read when a new one starts. */
  tick(turn: { ship: Turn; enemy: Turn }): void {
    if (this.#ticks % this.#ticksPerTurn === 0) {
      this.#pilots.ship.setTurn(turn.ship, this.#ticksPerTurn);
      this.#pilots.enemy.setTurn(turn.enemy, this.#ticksPerTurn);
    }
    this.duel.tick();
    this.#ticks += 1;
  }

  /** When time runs out, the ship with more hit points wins. */
  judge(): Outcome | 'draw' {
    const { outcome, ship, enemy } = this.duel;
    if (outcome) return outcome;
    if (ship.hitPoint === enemy.hitPoint) return 'draw';
    return ship.hitPoint > enemy.hitPoint ? 'win' : 'lose';
  }
}
