import { type ShipColor, createShip } from '../game/ship.ts';
import { onEscape, selectWithArrows } from './keyboard.ts';
import { showManual } from './manual.ts';
import { createShipButton, createShipChoice } from './sprites.ts';

const SHIPS: readonly (readonly [ShipColor, string])[] = [
  ['white', 'Snow White'],
  ['red', 'Rose Red'],
  ['navy', 'Dark Navy'],
  ['olive', 'Olive Green'],
];

/**
 * Lets the player choose with a click, a tap, or the arrow keys and Enter, or go back with Escape.
 * The initial ship has the focus at first.
 */
export function chooseShip(
  field: HTMLElement,
  {
    onChoose,
    onCancel,
    initial = 'white',
  }: { onChoose: (color: ShipColor) => void; onCancel: () => void; initial?: ShipColor },
  signal: AbortSignal,
): void {
  const choosing = new AbortController();
  const openSignal = AbortSignal.any([signal, choosing.signal]);
  const buttons = SHIPS.map(([color, name]) => {
    const button = createShipButton(createShip(color, false), name);
    button.addEventListener('focus', () => showManual(color));
    button.addEventListener('click', () => {
      choosing.abort();
      root.remove();
      onChoose(color);
    });
    return button;
  });
  const root = createShipChoice(buttons);
  field.append(root);
  onEscape(onCancel, openSignal);
  selectWithArrows(buttons, openSignal, buttons[SHIPS.findIndex(([color]) => color === initial)]);
}
