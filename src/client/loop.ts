/** One step of the game logic. The speed of the game does not depend on the refresh rate. */
export const TICK_MSEC = 16;

/** Longer gaps, such as a hidden tab, pause the game instead of fast-forwarding it. */
const MAX_GAP_MSEC = 250;

/** Converts the time between frames into a number of ticks, carrying over the remainder. */
export class TickCounter {
  readonly #maxGapMsec: number;
  #rest = 0;

  constructor(maxGapMsec = MAX_GAP_MSEC) {
    this.#maxGapMsec = maxGapMsec;
  }

  advance(elapsedMsec: number): number {
    this.#rest += Math.min(elapsedMsec, this.#maxGapMsec);
    const ticks = Math.floor(this.#rest / TICK_MSEC);
    this.#rest -= ticks * TICK_MSEC;
    return ticks;
  }
}

export interface Loop {
  /** Runs the ticks that are due, without waiting for the next frame. */
  catchUp(): void;
  stop(): void;
}

export function runLoop(tick: () => void, render: () => void, maxGapMsec?: number): Loop {
  const counter = new TickCounter(maxGapMsec);
  let previous = performance.now();
  let isRunning = true;
  const advance = (now: number): void => {
    // A frame's timestamp can be earlier than the last catch-up.
    if (now <= previous) return;
    const ticks = counter.advance(now - previous);
    previous = now;
    for (let i = 0; i < ticks && isRunning; i += 1) tick();
  };
  const onFrame = (now: number): void => {
    if (!isRunning) return;
    advance(now);
    render();
    requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
  return {
    catchUp: () => advance(performance.now()),
    stop: () => {
      isRunning = false;
    },
  };
}
