// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { startOnlineGame } from './online-game.ts';

type Listener = (data?: unknown) => void;

/** Stands in for the connection to the server. */
class FakeSocket {
  readonly #listeners = new Map<string, Listener>();
  readonly emit = vi.fn();
  active = true;

  on(event: string, listener: Listener): void {
    this.#listeners.set(event, listener);
  }

  receive(event: string, data?: unknown): void {
    this.#listeners.get(event)?.(data);
  }

  /** Like the real one, reports even a disconnection by the client itself. */
  disconnect(): void {
    if (!this.active) return;
    this.active = false;
    this.receive('disconnect');
  }
}

let socket: FakeSocket;
vi.mock('socket.io-client', () => ({
  io: () => {
    socket = new FakeSocket();
    return socket;
  },
}));

let field: HTMLElement;
let chatInput: HTMLInputElement;
let quit: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  // jsdom implements neither of these.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Element.prototype.animate = () => new EventTarget() as Animation;
  document.body.innerHTML = `
    <div><div id="field"><h1>Title</h1></div></div>
    <form id="chat"><output id="duelists"></output><input disabled /><button disabled></button></form>
  `;
  field = document.querySelector('#field') as HTMLElement;
  chatInput = document.querySelector('input') as HTMLInputElement;
  quit = startOnlineGame();
});

afterEach(() => {
  quit();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const join = () => {
  document.querySelector<HTMLButtonElement>('#field button')?.click();
  socket.receive('connect');
};

const expectNothingLeft = () => {
  expect(field.innerHTML).toBe('<h1>Title</h1>');
  // jsdom itself waits for a frame after a change of the focus.
  vi.advanceTimersByTime(20);
  expect(vi.getTimerCount()).toBe(0);
};

it('quits while the player chooses a ship', () => {
  quit();
  expectNothingLeft();
});

it('leaves the queue when the player quits while waiting', () => {
  join();
  expect(field.textContent).toContain('Waiting for an opponent.');
  expect(chatInput.disabled).toBe(false);
  quit();
  expect(socket.active).toBe(false);
  expect(chatInput.disabled).toBe(true);
  expectNothingLeft();
});

it('disconnects when the player quits during a duel', () => {
  join();
  socket.receive('ready', { ship: 'white', enemy: 'navy' });
  vi.advanceTimersByTime(2000);
  quit();
  expect(socket.active).toBe(false);
  expectNothingLeft();
});

it('offers another duel after a win', () => {
  join();
  socket.receive('ready', { ship: 'white', enemy: 'navy' });
  vi.advanceTimersByTime(2000);
  socket.receive('win');
  expect(socket.active).toBe(false);
  expect(chatInput.disabled).toBe(true);
  expect(field.textContent).toContain('You win.');
  vi.advanceTimersByTime(1000);
  expect(document.activeElement?.textContent).toBe('Play again');
});

it('offers another duel when the connection is lost', () => {
  join();
  socket.receive('ready', { ship: 'white', enemy: 'navy' });
  socket.disconnect();
  expect(field.textContent).toContain('Connection lost.');
  vi.advanceTimersByTime(1000);
  expect(field.textContent).toContain('Play again');
});
