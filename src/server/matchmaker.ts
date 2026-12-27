import type { ShipColor } from '../game/ship.ts';

export interface Duelist {
  readonly id: string;
  readonly foeId: string;
  readonly color: ShipColor;
}

/**
 * Pairs players in order of arrival, whichever ships they chose.
 * At most one player is waiting at any time.
 */
export class Matchmaker {
  readonly #duelists = new Map<string, Duelist>();
  #waiting: { id: string; color: ShipColor } | null = null;

  /** Returns the new pair, or null when the player has to wait. */
  join(id: string, color: ShipColor): [Duelist, Duelist] | null {
    const foe = this.#waiting;
    if (!foe) {
      this.#waiting = { id, color };
      return null;
    }
    this.#waiting = null;
    const pair: [Duelist, Duelist] = [
      { ...foe, foeId: id },
      { id, foeId: foe.id, color },
    ];
    for (const duelist of pair) this.#duelists.set(duelist.id, duelist);
    return pair;
  }

  find(id: string): Duelist | null {
    return this.#duelists.get(id) ?? null;
  }

  /** Ends the duel of the player. Returns the ID of the remaining opponent, if any. */
  leave(id: string): string | null {
    if (this.#waiting?.id === id) this.#waiting = null;
    const duelist = this.find(id);
    if (!duelist) return null;
    this.#duelists.delete(id);
    this.#duelists.delete(duelist.foeId);
    return duelist.foeId;
  }
}
