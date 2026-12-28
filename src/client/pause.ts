import { createMessage } from './sprites.ts';

export interface Pause {
  readonly isActive: boolean;
  /** Escape does nothing from then on. */
  stop(): void;
}

/** Lets the player pause and resume with Escape. */
export function allowPause(field: HTMLElement, onResume: () => void): Pause {
  const message = createMessage('Paused. Press Esc to resume.', '#99ff99');
  const listeners = new AbortController();
  let isActive = false;
  const onKeyDown = ({ key, repeat }: KeyboardEvent): void => {
    if (key !== 'Escape' || repeat) return;
    isActive = !isActive;
    if (isActive) {
      field.append(message);
    } else {
      message.remove();
      onResume();
    }
  };
  document.addEventListener('keydown', onKeyDown, { signal: listeners.signal });
  return {
    get isActive() {
      return isActive;
    },
    stop: () => listeners.abort(),
  };
}
