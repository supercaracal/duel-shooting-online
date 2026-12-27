import type { ShipColor } from '../game/ship.ts';

/** Opens the part of the manual about the ship. The browser closes the others, which share a name. */
export function showManual(color: ShipColor): void {
  const section = document.querySelector<HTMLDetailsElement>(`#manual [data-ship="${color}"]`);
  if (section) section.open = true;
}
