/** Runs the callback once after the delay, unless the signal is aborted before that. */
export function runLater(msec: number, signal: AbortSignal, callback: () => void): void {
  if (signal.aborted) return;
  const cancel = (): void => clearTimeout(timer);
  const timer = setTimeout(() => {
    signal.removeEventListener('abort', cancel);
    callback();
  }, msec);
  signal.addEventListener('abort', cancel, { once: true });
}
