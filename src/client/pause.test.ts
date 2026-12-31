// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowPause } from './pause.ts';

describe('allowPause', () => {
  const field = document.createElement('div');
  const onResume = vi.fn();
  let controller: AbortController;
  beforeEach(() => {
    controller = new AbortController();
  });
  afterEach(() => {
    controller.abort();
    field.replaceChildren();
    onResume.mockClear();
  });

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', init));

  it('pauses and resumes with Escape', () => {
    const pause = allowPause(field, onResume, controller.signal);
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
    const pause = allowPause(field, onResume, controller.signal);
    press({ key: 'ArrowUp' });
    press({ key: 'Escape', repeat: true });
    expect(pause.isActive).toBe(false);
  });

  it('does nothing once aborted', () => {
    const pause = allowPause(field, onResume, controller.signal);
    controller.abort();
    press({ key: 'Escape' });
    expect(pause.isActive).toBe(false);
  });
});
