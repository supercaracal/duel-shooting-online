// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allowDuelMenu } from './duel-menu.ts';

describe('allowDuelMenu', () => {
  const field = document.createElement('div');
  document.body.append(field);
  const onResume = vi.fn();
  const onExit = vi.fn();
  let controller: AbortController;
  beforeEach(() => {
    controller = new AbortController();
  });
  afterEach(() => {
    controller.abort();
    field.replaceChildren();
    onResume.mockClear();
    onExit.mockClear();
  });

  const allow = (opensOnClick = false) =>
    allowDuelMenu(
      field,
      { message: 'Paused.', resume: 'Resume', exit: 'Menu', onResume, onExit, opensOnClick },
      controller.signal,
    );

  const press = (init: KeyboardEventInit) =>
    document.dispatchEvent(new KeyboardEvent('keydown', init));

  it('pauses and resumes with Escape', () => {
    const menu = allow();
    press({ key: 'Escape' });
    expect(menu.isOpen).toBe(true);
    expect(field.textContent).toContain('Paused');
    expect(onResume).not.toHaveBeenCalled();
    press({ key: 'Escape' });
    expect(menu.isOpen).toBe(false);
    expect(field.textContent).toBe('');
    expect(onResume).toHaveBeenCalledOnce();
  });

  it('ignores other keys and a held Escape', () => {
    const menu = allow();
    press({ key: 'ArrowUp' });
    press({ key: 'Escape', repeat: true });
    expect(menu.isOpen).toBe(false);
  });

  it('has the focus on the first choice, and moves it with the arrow keys', () => {
    allow();
    press({ key: 'Escape' });
    expect(document.activeElement?.textContent).toBe('Resume');
    press({ key: 'ArrowRight' });
    expect(document.activeElement?.textContent).toBe('Menu');
    (document.activeElement as HTMLElement).click();
    expect(onExit).toHaveBeenCalledOnce();
    expect(onResume).not.toHaveBeenCalled();
  });

  it('keeps the arrow keys from the ship only while it is open', () => {
    const onKeyDown = vi.fn();
    document.addEventListener('keydown', onKeyDown, { signal: controller.signal });
    allow();
    press({ key: 'Escape' });
    onKeyDown.mockClear();
    press({ key: 'ArrowLeft' });
    expect(onKeyDown).not.toHaveBeenCalled();
    press({ key: 'Escape' });
    press({ key: 'ArrowLeft' });
    expect(onKeyDown).toHaveBeenCalledTimes(2);
  });

  it('opens with a click on the field only where it is allowed', () => {
    const menu = allow(true);
    field.click();
    expect(menu.isOpen).toBe(true);
    field.querySelector('button')?.click();
    expect(menu.isOpen).toBe(false);
  });

  it('closes when aborted', () => {
    allow();
    press({ key: 'Escape' });
    controller.abort();
    expect(field.childElementCount).toBe(0);
  });

  it('does nothing once aborted', () => {
    const menu = allow();
    controller.abort();
    press({ key: 'Escape' });
    expect(menu.isOpen).toBe(false);
  });
});
