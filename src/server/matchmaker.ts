import { pickShipColors } from '../game/duel.ts';
import type { Random } from '../game/random.ts';
import type { ShipColor } from '../game/ship.ts';

export interface Duelist {
  readonly id: string;
  readonly foeId: string;
  readonly color: ShipColor;
}

/** Pairs players in order of arrival, and gives them two different ships. At most one player is waiting at any time. */
export class Matchmaker {
  readonly #random: Random;
  readonly #duelists = new Map<string, Duelist>();
  #waitingId: string | null = null;

  constructor(random: Random) {
    this.#random = random;
  }

  /** Returns the new pair, or null when the player has to wait. */
  join(id: string): [Duelist, Duelist] | null {
    const foeId = this.#waitingId;
    if (foeId === null) {
      this.#waitingId = id;
      return null;
    }
    this.#waitingId = null;
    const { ship, enemy } = pickShipColors(this.#random);
    const pair: [Duelist, Duelist] = [
      { id: foeId, foeId: id, color: ship },
      { id, foeId, color: enemy },
    ];
    for (const duelist of pair) this.#duelists.set(duelist.id, duelist);
    return pair;
  }

  find(id: string): Duelist | null {
    return this.#duelists.get(id) ?? null;
  }

  /** Ends the duel of the player. Returns the ID of the remaining opponent, if any. */
  leave(id: string): string | null {
    if (this.#waitingId === id) this.#waitingId = null;
    const duelist = this.find(id);
    if (!duelist) return null;
    this.#duelists.delete(id);
    this.#duelists.delete(duelist.foeId);
    return duelist.foeId;
  }
}
