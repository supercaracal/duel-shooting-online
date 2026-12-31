import { createPlayAgainButton } from './sprites.ts';
import { runLater } from './timer.ts';

/** Keeps the last taps and key presses of a duel from starting the next one. */
const DELAY_MSEC = 1000;

/** Shows a button below the outcome. It has the focus, so Enter works too. */
export function offerPlayAgain(
  field: HTMLElement,
  onAccept: () => void,
  signal: AbortSignal,
): void {
  runLater(DELAY_MSEC, signal, () => {
    const button = createPlayAgainButton();
    button.addEventListener('click', onAccept);
    field.append(button);
    button.focus({ preventScroll: true });
  });
}
