/** Formats the local time as YYYY-MM-DD HH:MM:SS. */
export function formatTime(date: Date): string {
  const pad = (part: number, length = 2) => String(part).padStart(length, '0');
  const day = [pad(date.getFullYear(), 4), pad(date.getMonth() + 1), pad(date.getDate())];
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => pad(part));
  return `${day.join('-')} ${time.join(':')}`;
}

/** Keeps the element showing the current time. */
export function runClock(element: HTMLElement): void {
  const now = new Date();
  element.textContent = formatTime(now);
  // An interval would drift away from the start of each second.
  setTimeout(() => runClock(element), 1000 - now.getMilliseconds());
}
