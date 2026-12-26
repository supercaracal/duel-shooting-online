import type { Pilot } from './command.ts';
import { giveCommand, moveShips } from './duel.ts';
import type { Ship } from './ship.ts';
import { type ShipAction, applyState, captureState } from './sync.ts';

/**
 * A duel whose enemy ship is controlled over the network. Both players run their own copy
 * and each one decides the state of their own ship only. That is why the enemy ship going
 * down here means nothing: the opponent reports the loss.
 */
export class OnlineDuel {
  readonly ship: Ship;
  readonly enemy: Ship;
  readonly #pilot: Pilot;
  readonly #send: (action: ShipAction) => void;

  constructor(
    ships: { ship: Ship; enemy: Ship },
    pilot: Pilot,
    send: (action: ShipAction) => void,
  ) {
    this.ship = ships.ship;
    this.enemy = ships.enemy;
    this.#pilot = pilot;
    this.#send = send;
  }

  get isLost(): boolean {
    return this.ship.hitPoint === 0;
  }

  tick(): void {
    if (this.isLost) return;
    moveShips(this.ship, this.enemy);
    if (this.isLost) return;
    const command = this.#pilot.nextCommand();
    if (!command) return;
    this.#send({ command, state: captureState(this.ship) });
    giveCommand(this.ship, this.enemy, command);
  }

  receive(action: ShipAction): void {
    applyState(this.enemy, action);
    giveCommand(this.enemy, this.ship, action.command);
  }
}
