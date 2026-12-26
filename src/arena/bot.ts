import { FIELD_WIDTH } from '../game/field.ts';
import { SHIP_WIDTH } from '../game/ship.ts';
import type { Observation } from './observation.ts';
import type { Decision, Player, Seat } from './player.ts';

const REACH = 60;

/** A free opponent that needs no API: goes to the closest safe place and shoots. */
export class BotPlayer implements Player {
  readonly name = 'bot';
  readonly #seat: Seat;

  constructor(seat: Seat) {
    this.#seat = seat;
  }

  decide({ you, enemy, incomingBullets }: Observation): Promise<Decision> {
    const { ticksPerTurn, color } = this.#seat;
    const threats = incomingBullets.map(({ x, landingX }) => landingX ?? x);
    let best = { move: 0, cost: Infinity };
    for (let move = -ticksPerTurn; move <= ticksPerTurn; move += 1) {
      const x = you.x + move * 10;
      if (x < SHIP_WIDTH / 2 || x > FIELD_WIDTH - SHIP_WIDTH / 2) continue;
      const hits = threats.filter((threat) => Math.abs(threat - x) < REACH).length;
      const cost = hits * 1000 + Math.abs(enemy.x - x) + Math.abs(move);
      if (cost < best.cost) best = { move, cost };
    }
    const isAligned = Math.abs(enemy.x - you.x) < REACH;
    const action = color === 'white' && !isAligned ? 'funnel' : 'attack';
    const reason = threats.length > 0 ? 'Dodging, then shooting.' : 'All clear. Shooting.';
    return Promise.resolve({ move: best.move, action, reason });
  }

  report(): string {
    return 'no API calls';
  }
}
