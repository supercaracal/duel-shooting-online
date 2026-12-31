import { selectWithArrows } from './keyboard.ts';
import { createChoiceButton, createChoices } from './sprites.ts';

export interface Choice {
  label: string;
  onChoose: () => void;
}

/**
 * Shows buttons below the messages of the field until one of them is chosen or the signal is
 * aborted. The first one has the focus. Returns a function that removes them.
 */
export function showChoices(
  field: HTMLElement,
  choices: readonly Choice[],
  signal: AbortSignal,
): () => void {
  const closing = new AbortController();
  const close = (): void => closing.abort();
  const openSignal = AbortSignal.any([signal, closing.signal]);
  const buttons = choices.map(({ label, onChoose }) => {
    const button = createChoiceButton(label);
    button.addEventListener('click', () => {
      close();
      onChoose();
    });
    return button;
  });
  const root = createChoices(buttons);
  // The ship must not react to a tap on a button.
  root.addEventListener('pointerdown', (event) => event.stopPropagation());
  openSignal.addEventListener('abort', () => root.remove(), { once: true });
  field.append(root);
  selectWithArrows(buttons, openSignal);
  return close;
}
