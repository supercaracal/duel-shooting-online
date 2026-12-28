import { type ShipColor, createShip } from '../game/ship.ts';
import { showManual } from './manual.ts';
import { createShipButton, createShipChoice } from './sprites.ts';

const SHIPS: readonly (readonly [ShipColor, string])[] = [
  ['white', 'White Demon'],
  ['red', 'Red Comet'],
  ['navy', 'Dark Emperor'],
  ['olive', 'Olive Tank'],
];

/**
 * Lets the player choose with a click, a tap, or the arrow keys and Enter.
 * The initial ship has the focus at first.
 */
export function chooseShip(
  field: HTMLElement,
  onChoose: (color: ShipColor) => void,
  initial: ShipColor = 'white',
): void {
  const buttons = SHIPS.map(([color, name]) => {
    const button = createShipButton(createShip(color, false), name);
    button.addEventListener('focus', () => showManual(color));
    button.addEventListener('click', () => {
      root.remove();
      onChoose(color);
    });
    return button;
  });
  const root = createShipChoice(buttons);
  root.addEventListener('keydown', (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement);
    buttons[(index + step + buttons.length) % buttons.length]?.focus();
  });
  field.append(root);
  buttons[SHIPS.findIndex(([color]) => color === initial)]?.focus();
}
