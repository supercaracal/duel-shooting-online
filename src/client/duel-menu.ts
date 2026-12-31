import { showChoices } from './choices.ts';
import { onEscape } from './keyboard.ts';
import { createMessage } from './sprites.ts';

export interface DuelMenu {
  readonly isOpen: boolean;
}

interface Options {
  message: string;
  /** Labels of the two choices. */
  resume: string;
  exit: string;
  onOpen?: () => void;
  onResume?: () => void;
  onExit: () => void;
  /** For the demo, where a tap has no other meaning. */
  opensOnClick?: boolean;
}

/** Lets the player open and close a menu over a duel with Escape until the signal is aborted. */
export function allowDuelMenu(
  field: HTMLElement,
  { message, resume, exit, onOpen, onResume, onExit, opensOnClick = false }: Options,
  signal: AbortSignal,
): DuelMenu {
  const text = createMessage(message, '#99ff99');
  let closeChoices: (() => void) | null = null;
  const close = (): void => {
    closeChoices?.();
    closeChoices = null;
    text.remove();
    onResume?.();
  };
  const open = (): void => {
    onOpen?.();
    field.append(text);
    closeChoices = showChoices(
      field,
      [
        { label: resume, onChoose: close },
        { label: exit, onChoose: onExit },
      ],
      signal,
    );
  };
  onEscape(() => (closeChoices ? close() : open()), signal);
  signal.addEventListener('abort', () => text.remove(), { once: true });
  if (opensOnClick) {
    const onClick = ({ target }: Event): void => {
      if (closeChoices || (target instanceof Element && target.closest('button, a'))) return;
      open();
    };
    field.addEventListener('click', onClick, { signal });
  }
  return {
    get isOpen() {
      return closeChoices !== null;
    },
  };
}
