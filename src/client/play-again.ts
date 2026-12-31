import { showChoices } from './choices.ts';
import { onEscape } from './keyboard.ts';
import { runLater } from './timer.ts';

/** Keeps the last taps and key presses of a duel from starting the next one. */
const DELAY_MSEC = 1000;

/** Lets the player choose below the outcome what to do next. */
export function offerPlayAgain(
  field: HTMLElement,
  { onAccept, onExit }: { onAccept: () => void; onExit: () => void },
  signal: AbortSignal,
): void {
  runLater(DELAY_MSEC, signal, () => {
    const answering = new AbortController();
    onEscape(onExit, AbortSignal.any([signal, answering.signal]));
    const accept = (): void => {
      answering.abort();
      onAccept();
    };
    showChoices(
      field,
      [
        { label: 'Play again', onChoose: accept },
        { label: 'Menu', onChoose: onExit },
      ],
      signal,
    );
  });
}
