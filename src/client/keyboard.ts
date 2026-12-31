const STEPS: Readonly<Record<string, number>> = {
  ArrowLeft: -1,
  ArrowUp: -1,
  ArrowRight: 1,
  ArrowDown: 1,
};

const isTyping = ({ target }: Event): boolean => target instanceof HTMLInputElement;

/** Calls back on every press of Escape until the signal is aborted, except in the chat form. */
export function onEscape(callback: () => void, signal: AbortSignal): void {
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !event.repeat && !isTyping(event)) callback();
  };
  document.addEventListener('keydown', onKeyDown, { signal });
}

export function pressEscape(): void {
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
}

/**
 * Focuses the initial button, and moves the focus with the arrow keys until the signal is aborted.
 * The browser itself handles Enter. A click elsewhere takes the focus away, but the next arrow key
 * brings it back.
 */
export function selectWithArrows(
  buttons: readonly HTMLButtonElement[],
  signal: AbortSignal,
  initial = buttons[0],
): void {
  const enabled = buttons.filter(({ disabled }) => !disabled);
  let last = initial;
  const focus = (button?: HTMLButtonElement): void => {
    last = button;
    button?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || isTyping(event)) return;
    // A held Enter must not go on to choose something on the next screen.
    if (event.key === 'Enter' && event.repeat) event.preventDefault();
    const step = Object.hasOwn(STEPS, event.key) ? STEPS[event.key] : undefined;
    if (!step) return;
    event.preventDefault();
    // Neither the ship nor the page moves in the meantime.
    event.stopPropagation();
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    focus(index < 0 ? last : enabled[(index + step + enabled.length) % enabled.length]);
  };
  document.addEventListener('keydown', onKeyDown, { capture: true, signal });
  focus(initial);
}
