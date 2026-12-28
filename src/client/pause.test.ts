// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { type Pause, allowPause } from './pause.ts';

describe('allowPause', () => {
  const field = document.createElement('div');
  const onResume = vi.fn();
  let pause: Pause;
  afterEach(() => {
    pause.stop();
    field.replaceChildren();
    onResume.mockClear();
  });

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', init));

  it('pauses and resumes with Escape', () => {
    pause = allowPause(field, onResume);
    press({ key: 'Escape' });
    expect(pause.isActive).toBe(true);
    expect(field.textContent).toContain('Paused');
    expect(onResume).not.toHaveBeenCalled();
    press({ key: 'Escape' });
    expect(pause.isActive).toBe(false);
    expect(field.textContent).toBe('');
    expect(onResume).toHaveBeenCalledOnce();
  });

  it('ignores other keys and a held Escape', () => {
    pause = allowPause(field, onResume);
    press({ key: 'ArrowUp' });
    press({ key: 'Escape', repeat: true });
    expect(pause.isActive).toBe(false);
  });

  it('does nothing once stopped', () => {
    pause = allowPause(field, onResume);
    pause.stop();
    press({ key: 'Escape' });
    expect(pause.isActive).toBe(false);
  });
});
