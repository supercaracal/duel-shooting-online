// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { embedServerUrl } from '../shared/online-server.ts';
import { startApp } from './app.ts';

const page = readFileSync('src/client/index.html', 'utf8');
const serverUrl = 'http://localhost:8080';

const listeners: Parameters<typeof window.removeEventListener>[] = [];

beforeEach(() => {
  vi.useFakeTimers();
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
  vi.restoreAllMocks();
});

/** As if the player had edited the URL or used the back button. */
const visit = (hash: string) => {
  history.replaceState(null, '', `/${hash}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
};

const start = (hash = '', html = embedServerUrl(page, serverUrl)) => {
  history.replaceState(null, '', `/${hash}`);
  const { head, body } = new DOMParser().parseFromString(html, 'text/html');
  for (const element of head.querySelectorAll('script, link')) element.remove();
  document.head.innerHTML = head.innerHTML;
  document.body.innerHTML = body.innerHTML;
  startApp();
};

const press = (key: string) =>
  (document.activeElement ?? document).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
const chooseFocused = () => (document.activeElement as HTMLElement).click();
const focused = () => document.activeElement?.firstChild?.textContent;
const isHidden = (selector: string) => document.querySelector<HTMLElement>(selector)?.hidden;

it('starts with the menu', () => {
  start();
  const names = [...document.querySelectorAll('#field button')].map(
    (button) => button.firstChild?.textContent,
  );
  expect(names).toEqual(['Demo', 'Training', 'Offline', 'Online']);
  expect(focused()).toBe('Demo');
  expect([isHidden('#manual'), isHidden('#chat')]).toEqual([true, true]);
});

it('opens a mode with the keyboard and comes back to where the player was', () => {
  start();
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

it('opens the mode in the URL', () => {
  start('#online');
  expect(document.title).toBe('Duel Shooting Online');
  expect(isHidden('#chat')).toBe(false);
  visit('#demo');
  expect(document.title).toBe('Duel Shooting Demo');
  expect([isHidden('#manual'), isHidden('#chat')]).toEqual([true, true]);
  visit('#unknown');
  expect(document.title).toBe('Duel Shooting');
});

it('does not offer the online mode without a server', () => {
  start('#online', page);
  expect(document.title).toBe('Duel Shooting');
  const online = [...document.querySelectorAll('button')].find(({ textContent }) =>
    textContent.startsWith('Online'),
  );
  expect(online?.disabled).toBe(true);
  expect(online?.textContent).toContain('Not available');
  press('ArrowUp');
  expect(focused()).toBe('Offline');
});

it('goes back with the button next to the field', () => {
  start('#training');
  document.querySelector<HTMLElement>('#menu-button')?.click();
  expect(document.title).toBe('Duel Shooting');
});
