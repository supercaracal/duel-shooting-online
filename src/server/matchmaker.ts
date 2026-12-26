import { type Random, oneIn } from '../game/random.ts';
import type { ShipColor } from '../game/ship.ts';

export interface Duelist {
  readonly id: string;
  readonly foeId: string;
  readonly color: ShipColor;
}

/** Pairs players in the order they come. At most one player is waiting at any time. */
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
    const color = oneIn(this.#random, 3) ? 'navy' : 'white';
    const pair: [Duelist, Duelist] = [
      { id: foeId, foeId: id, color },
      { id, foeId, color: 'red' },
    ];
    for (const duelist of pair) this.#duelists.set(duelist.id, duelist);
    return pair;
  }

  find(id: string): Duelist | null {
    return this.#duelists.get(id) ?? null;
  }

  /** Ends the duel of the player. Returns the opponent who is left behind, if any. */
  leave(id: string): string | null {
    if (this.#waitingId === id) this.#waitingId = null;
    const duelist = this.find(id);
    if (!duelist) return null;
    this.#duelists.delete(id);
    this.#duelists.delete(duelist.foeId);
    return duelist.foeId;
  }
}
