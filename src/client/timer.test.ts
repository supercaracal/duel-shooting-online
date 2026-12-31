import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { runLater } from './timer.ts';

const callback = vi.fn();
beforeEach(() => {
  vi.useFakeTimers();
  callback.mockClear();
});
afterEach(() => {
  vi.useRealTimers();
});

it('runs the callback once after the delay', () => {
  runLater(100, new AbortController().signal, callback);
  vi.advanceTimersByTime(99);
  expect(callback).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1000);
  expect(callback).toHaveBeenCalledOnce();
});

it('does nothing once aborted', () => {
  const controller = new AbortController();
  runLater(100, controller.signal, callback);
  controller.abort();
  runLater(100, controller.signal, callback);
  expect(vi.getTimerCount()).toBe(0);
  vi.advanceTimersByTime(1000);
  expect(callback).not.toHaveBeenCalled();
});
