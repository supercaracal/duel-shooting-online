/** Game logic always runs in this coordinate space, regardless of the display size. */
export const FIELD_WIDTH = 720;
export const FIELD_HEIGHT = 480;

/** Largest scale at which the whole field fits in the available area. */
export function fitScale(availableWidth: number, availableHeight: number): number {
  return Math.max(0, Math.min(availableWidth / FIELD_WIDTH, availableHeight / FIELD_HEIGHT));
}
