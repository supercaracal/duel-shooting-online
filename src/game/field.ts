/** Game logic always runs in this coordinate space, regardless of the display size. */
export const FIELD_WIDTH = 776;
export const FIELD_HEIGHT = 480;

/** Width and height of a bullet. Its top and left are those of this box. */
export const BULLET_SIZE = 30;

/** The areas that the AI moves between and that the navy ship aims at. */
export const AREA_COUNT = 8;
export const AREA_WIDTH = FIELD_WIDTH / AREA_COUNT;

/** Largest scale at which the whole field fits in the available area. */
export function fitScale(availableWidth: number, availableHeight: number): number {
  return Math.max(0, Math.min(availableWidth / FIELD_WIDTH, availableHeight / FIELD_HEIGHT));
}
