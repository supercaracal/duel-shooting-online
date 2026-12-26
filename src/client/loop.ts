/** One step of the game logic. The speed of the game does not depend on the refresh rate. */
export const TICK_MSEC = 16;

/** Longer gaps, such as a hidden tab, pause the game instead of fast-forwarding it. */
const MAX_GAP_MSEC = 250;

/** Converts the time between frames into a number of ticks, carrying over the remainder. */
export class TickCounter {
  #rest = 0;

  advance(elapsedMsec: number): number {
    this.#rest += Math.min(elapsedMsec, MAX_GAP_MSEC);
    const ticks = Math.floor(this.#rest / TICK_MSEC);
    this.#rest -= ticks * TICK_MSEC;
    return ticks;
  }
}

/** Returns a function that stops the loop. */
export function runLoop(tick: () => void, render: () => void): () => void {
  const counter = new TickCounter();
  let previous = performance.now();
  let isRunning = true;
  const onFrame = (now: number): void => {
    const ticks = counter.advance(Math.max(0, now - previous));
    previous = now;
    for (let i = 0; i < ticks; i += 1) tick();
    render();
    if (isRunning) requestAnimationFrame(onFrame);
  };
  requestAnimationFrame(onFrame);
  return () => {
    isRunning = false;
  };
}
