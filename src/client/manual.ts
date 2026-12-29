import { COLORS, type ShipColor, createShip } from '../game/ship.ts';
import { createShip as createShipElement } from './sprites.ts';

function findSection(color: ShipColor): HTMLDetailsElement | null {
  return document.querySelector(`#manual [data-ship="${color}"]`);
}

/** Draws the ships in the manual in the same way as those on the field. */
export function drawManualShips(): void {
  for (const color of COLORS) {
    const { root } = createShipElement(createShip(color, false));
    root.style.position = 'relative';
    findSection(color)?.querySelector('.ship')?.replaceChildren(root);
  }
}

/** Opens the part of the manual about the ship. The browser closes the others, which share a name. */
export function showManual(color: ShipColor): void {
  const section = findSection(color);
  if (section) section.open = true;
}
