import type { Pilot } from './command.ts';
import { giveCommand, moveShips } from './duel.ts';
import { RedShip, type Ship } from './ship.ts';
import { type ShipAction, applyState, captureState } from './sync.ts';

/**
 * A duel whose enemy ship is controlled over the network. Each player runs their own
 * copy, which is authoritative only for their own ship. The enemy ship going down here
 * therefore means nothing: it is up to the opponent to report the loss.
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
    const input = this.#pilot.nextCommand();
    if (!input) return;
    // Decided here, because the bullets on the opponent's screen are at different positions.
    const command =
      input === 'dodge' && this.ship instanceof RedShip ? this.ship.chooseDodge(this.enemy) : input;
    this.#send({ command, state: captureState(this.ship) });
    giveCommand(this.ship, this.enemy, command);
  }

  receive(action: ShipAction): void {
    applyState(this.enemy, action);
    giveCommand(this.enemy, this.ship, action.command);
  }
}
