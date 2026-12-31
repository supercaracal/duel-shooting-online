// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startApp } from './app.ts';

const page = readFileSync('src/client/index.html', 'utf8');
const fetchStatus = vi.fn<() => Promise<{ status: number }>>();

const listeners: Parameters<typeof window.removeEventListener>[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  fetchStatus.mockReset().mockResolvedValue({ status: 204 });
  vi.stubGlobal('fetch', fetchStatus);
  // jsdom implements none of these.
  Element.prototype.animate = () => new EventTarget() as Animation;
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  const { addEventListener } = window;
  vi.spyOn(window, 'addEventListener').mockImplementation(
    (...args: Parameters<typeof addEventListener>) => {
      if (args[0] === 'popstate') listeners.push([args[0], args[1]]);
      addEventListener.apply(window, args);
    },
  );
});

afterEach(() => {
  // Back to the menu, which quits the mode.
  visit('');
  for (const args of listeners.splice(0)) window.removeEventListener(...args);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** As if the player had edited the URL or used the back button. */
const visit = (hash: string) => {
  history.replaceState(null, '', `/${hash}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

/** Waits for the answer about the online mode. */
const settle = () => vi.advanceTimersByTimeAsync(0);

const start = async (hash = '') => {
  history.replaceState(null, '', `/${hash}`);
  const { head, body } = new DOMParser().parseFromString(page, 'text/html');
  for (const element of head.querySelectorAll('script, link')) element.remove();
  document.head.innerHTML = head.innerHTML;
  document.body.innerHTML = body.innerHTML;
  startApp();
  await settle();
};

const press = (key: string) =>
  (document.activeElement ?? document).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
const chooseFocused = () => (document.activeElement as HTMLElement).click();
const focused = () => document.activeElement?.firstChild?.textContent;
const onlineButton = () =>
  [...document.querySelectorAll('button')].find(({ textContent }) =>
    textContent.startsWith('Online'),
  );
const isHidden = (selector: string) => document.querySelector<HTMLElement>(selector)?.hidden;

it('starts with the menu', async () => {
  await start();
  const names = [...document.querySelectorAll('#field button')].map(
    (button) => button.firstChild?.textContent,
  );
  expect(names).toEqual(['Demo', 'Training', 'Offline', 'Online']);
  expect(focused()).toBe('Demo');
  expect([isHidden('#manual'), isHidden('#chat')]).toEqual([true, true]);
});

it('opens a mode with the keyboard and comes back to where the player was', async () => {
  await start();
  press('ArrowDown');
  press('ArrowDown');
  chooseFocused();
  expect(location.hash).toBe('#offline');
  expect(document.title).toBe('Duel Shooting Offline');
  expect(document.querySelector('#field')?.textContent).toContain('Choose your ship');
  expect([isHidden('#manual'), isHidden('#chat')]).toEqual([false, true]);
  press('Escape');
  expect(location.hash).toBe('');
  expect(document.title).toBe('Duel Shooting');
  expect(focused()).toBe('Offline');
});

it('opens the mode in the URL', async () => {
  await start('#online');
  expect(document.title).toBe('Duel Shooting Online');
  expect(isHidden('#chat')).toBe(false);
  visit('#demo');
  expect(document.title).toBe('Duel Shooting Demo');
  expect([isHidden('#manual'), isHidden('#chat')]).toEqual([true, true]);
  visit('#unknown');
  expect(document.title).toBe('Duel Shooting');
});

it.each([
  ['an error', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['404', () => Promise.resolve({ status: 404 })],
  ['a page', () => Promise.resolve({ status: 200 })],
])('does not offer the online mode if the answer is %s', async (_name, answer) => {
  fetchStatus.mockImplementation(answer);
  await start('#online');
  expect(document.title).toBe('Duel Shooting');
  expect(onlineButton()?.disabled).toBe(true);
  expect(onlineButton()?.textContent).toContain('Not available');
  press('ArrowUp');
  expect(focused()).toBe('Offline');
});

it('checks for the server on every visit to the menu', async () => {
  fetchStatus.mockResolvedValue({ status: 500 });
  await start();
  expect(onlineButton()?.disabled).toBe(true);
  visit('#training');
  fetchStatus.mockResolvedValue({ status: 204 });
  visit('');
  press('ArrowUp');
  expect(focused()).toBe('Demo');
  await settle();
  expect(onlineButton()?.disabled).toBe(false);
  expect(focused()).toBe('Demo');
});

it('ignores an answer that comes after the player has left the menu', async () => {
  let answer = (_: { status: number }): void => undefined;
  fetchStatus.mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await start();
  visit('#training');
  const choice = document.querySelector('#field button');
  answer({ status: 204 });
  await settle();
  expect(document.querySelector('#field button')).toBe(choice);
});

it('goes back with the button next to the field', async () => {
  await start('#training');
  document.querySelector<HTMLElement>('#menu-button')?.click();
  expect(document.title).toBe('Duel Shooting');
});
