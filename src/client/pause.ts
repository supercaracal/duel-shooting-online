import { createMessage } from './sprites.ts';

export interface Pause {
  readonly isActive: boolean;
}

/** Lets the player pause and resume with Escape until the signal is aborted. */
export function allowPause(field: HTMLElement, onResume: () => void, signal: AbortSignal): Pause {
  const message = createMessage('Paused. Press Esc to resume.', '#99ff99');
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
  document.addEventListener('keydown', onKeyDown, { signal });
  return {
    get isActive() {
      return isActive;
    },
  };
}
