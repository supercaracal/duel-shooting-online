import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { TICK_MSEC } from './loop.ts';
import { createChatLayer, createChatMessage, place } from './sprites.ts';

/** Makes a message fly across the field from right to left. */
function fly(layer: HTMLElement, text: string): void {
  const element = createChatMessage(text);
  layer.append(element);
  const { offsetWidth, offsetHeight } = element;
  const top = Math.random() * FIELD_HEIGHT;
  place(element, Math.max(0, Math.min(top, FIELD_HEIGHT - offsetHeight)), 0);
  const speed = 5 + Math.floor(Math.random() * 10);
  const flight = element.animate(
    { translate: [`${FIELD_WIDTH}px`, `${-offsetWidth}px`] },
    ((FIELD_WIDTH + offsetWidth) / speed) * TICK_MSEC,
  );
  flight.addEventListener('finish', () => element.remove());
}

export interface Chat {
  show(text: string): void;
  close(): void;
}

export function openChat(
  field: HTMLElement,
  form: HTMLFormElement,
  send: (text: string) => void,
): Chat {
  const layer = createChatLayer();
  field.append(layer);
  const input = form.querySelector('input');
  const button = form.querySelector('button');
  if (!input || !button) throw new Error('The chat form is incomplete');

  // Disabled in the page, because there is no connection until a ship is chosen.
  const setEnabled = (isEnabled: boolean): void => {
    input.disabled = !isEnabled;
    button.disabled = !isEnabled;
  };
  setEnabled(true);
  const listeners = new AbortController();
  const onSubmit = (event: SubmitEvent): void => {
    event.preventDefault();
    if (input.disabled) return;
    const text = input.value.trim();
    if (text) send(text);
    input.value = '';
    // Returns keyboard control to the ship.
    input.blur();
  };
  form.addEventListener('submit', onSubmit, { signal: listeners.signal });
  return {
    show: (text) => fly(layer, text),
    close: () => {
      setEnabled(false);
      // The next duel opens the chat again.
      listeners.abort();
    },
  };
}
