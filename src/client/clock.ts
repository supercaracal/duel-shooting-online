import { runLater } from './timer.ts';

/** Formats the local time as YYYY-MM-DD HH:MM:SS. */
export function formatTime(date: Date): string {
  const pad = (part: number, length = 2) => String(part).padStart(length, '0');
  const day = [pad(date.getFullYear(), 4), pad(date.getMonth() + 1), pad(date.getDate())];
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => pad(part));
  return `${day.join('-')} ${time.join(':')}`;
}

/** Adds the current time below the title of the field. */
export function showClock(field: HTMLElement, signal: AbortSignal): void {
  const clock = document.createElement('time');
  clock.id = 'clock';
  field.append(clock);
  runClock(clock, signal);
}

/** Keeps the element showing the current time until the signal is aborted. */
export function runClock(element: HTMLElement, signal: AbortSignal): void {
  const now = new Date();
  element.textContent = formatTime(now);
  // An interval would drift away from the start of each second.
  runLater(1000 - now.getMilliseconds(), signal, () => runClock(element, signal));
}
