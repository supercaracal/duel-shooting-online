// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startLocalGame } from './local-game.ts';

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom implements neither of these.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Element.prototype.animate = () => new EventTarget() as Animation;
  document.body.innerHTML = '<div><div id="field"></div></div>';
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('pauses and resumes the demo with Escape', () => {
  const field = document.querySelector('#field');
  const pressEscape = () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

  startLocalGame('demo');
  vi.advanceTimersByTime(3500);
  pressEscape();
  const paused = field?.textContent;
  expect(paused).toContain('Paused');
  vi.advanceTimersByTime(2000);
  // Includes the elapsed seconds.
  expect(field?.textContent).toBe(paused);

  pressEscape();
  const resumed = field?.textContent;
  expect(resumed).not.toContain('Paused');
  vi.advanceTimersByTime(2000);
  expect(field?.textContent).not.toBe(resumed);
});
