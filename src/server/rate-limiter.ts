/** Allows one use per interval on average, and some more at once. */
export class RateLimiter {
  readonly #intervalMsec: number;
  readonly #burst: number;
  /** Uses that the time has not made up for yet. */
  #backlog = 0;
  #updatedAt = performance.now();

  constructor(intervalMsec: number, burst: number) {
    this.#intervalMsec = intervalMsec;
    this.#burst = burst;
  }

  /** Returns false when there are too many uses. Those do not count. */
  use(): boolean {
    const now = performance.now();
    this.#backlog = Math.max(this.#backlog - (now - this.#updatedAt) / this.#intervalMsec, 0);
    this.#updatedAt = now;
    if (this.#backlog + 1 > this.#burst) return false;
    this.#backlog += 1;
    return true;
  }
}
