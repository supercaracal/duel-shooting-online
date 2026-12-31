// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { formatTime, runClock, showClock } from './clock.ts';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

it('pads each part of the time', () => {
  expect(formatTime(new Date(2026, 0, 2, 3, 4, 5))).toBe('2026-01-02 03:04:05');
});

it('changes at the start of each second', () => {
  vi.setSystemTime(new Date(2026, 11, 31, 23, 59, 58, 700));
  const element = document.createElement('time');
  runClock(element, new AbortController().signal);
  expect(element.textContent).toBe('2026-12-31 23:59:58');
  vi.advanceTimersByTime(299);
  expect(element.textContent).toBe('2026-12-31 23:59:58');
  vi.advanceTimersByTime(1);
  expect(element.textContent).toBe('2026-12-31 23:59:59');
  vi.advanceTimersByTime(1000);
  expect(element.textContent).toBe('2027-01-01 00:00:00');
});

it('adds the clock to the field', () => {
  vi.setSystemTime(new Date(2026, 0, 2, 3, 4, 5));
  const field = document.createElement('div');
  showClock(field, new AbortController().signal);
  expect(field.querySelector('#clock')?.textContent).toBe('2026-01-02 03:04:05');
});
