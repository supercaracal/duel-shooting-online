import { COLORS, createShip } from '../game/ship.ts';
import { fitField } from './fit-field.ts';
import { selectWithArrows } from './keyboard.ts';
import { createMenu, createMenuButton } from './sprites.ts';

export interface MenuItem<T> {
  value: T;
  name: string;
  summary: string;
  isDisabled?: boolean;
}

/** Shows the title screen. The initial item has the focus. Returns a function that removes it. */
export function showMenu<T>(
  field: HTMLElement,
  items: readonly MenuItem<T>[],
  onChoose: (value: T) => void,
  initial?: T,
): () => void {
  const quitting = new AbortController();
  const { signal } = quitting;
  fitField(field, signal);
  const buttons = items.map(({ value, name, summary, isDisabled = false }) => {
    const button = createMenuButton(name, summary, isDisabled);
    button.addEventListener('click', () => onChoose(value));
    return button;
  });
  const root = createMenu(
    COLORS.map((color) => createShip(color, false)),
    buttons,
  );
  field.append(root);
  const index = items.findIndex(({ value, isDisabled }) => value === initial && !isDisabled);
  selectWithArrows(buttons, signal, buttons[Math.max(index, 0)]);
  return () => {
    quitting.abort();
    root.remove();
  };
}
