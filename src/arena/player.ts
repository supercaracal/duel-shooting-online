import type { Command } from '../game/command.ts';
import type { ShipColor } from '../game/ship.ts';
import type { Observation } from './observation.ts';

export interface Decision {
  move: number;
  action: Command;
  reason: string;
}

/** Decides one turn at a time. The game is paused meanwhile, so it may take as long as it needs. */
export interface Player {
  readonly name: string;
  /** Null passes the turn. */
  decide(observation: Observation): Promise<Decision | null>;
  /** Printed after the match. */
  report(): string;
}

export interface Seat {
  color: ShipColor;
  enemyColor: ShipColor;
  ticksPerTurn: number;
}
