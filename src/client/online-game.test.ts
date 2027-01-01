// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ClientMessage } from '../shared/messages.ts';
import { startOnlineGame } from './online-game.ts';
import type { ConnectionListener } from './server-connection.ts';

let listener: ConnectionListener;
let connection: AbortSignal;
const send = vi.fn<(message: ClientMessage) => void>();
vi.mock('./server-connection.ts', () => ({
  connectToServer: (_ship: unknown, newListener: ConnectionListener, signal: AbortSignal) => {
    listener = newListener;
    connection = signal;
    return send;
  },
}));

let field: HTMLElement;
let chatInput: HTMLInputElement;
let quit: () => void;
const onExit = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  onExit.mockClear();
  send.mockClear();
  // jsdom implements neither of these.
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  Element.prototype.animate = () => new EventTarget() as Animation;
  document.body.innerHTML = `
    <div><div id="field"><h1>Title</h1></div></div>
    <form id="chat"><output id="duelists"></output><input disabled /><button disabled></button></form>
  `;
  field = document.querySelector('#field') as HTMLElement;
  chatInput = document.querySelector('input') as HTMLInputElement;
  quit = startOnlineGame(onExit);
});

afterEach(() => {
  quit();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const join = () => {
  document.querySelector<HTMLButtonElement>('#field button')?.click();
  listener.onOpen();
};

const startDuel = () =>
  listener.onMessage({ type: 'ready', match: { ship: 'white', enemy: 'navy' } });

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
  expect(connection.aborted).toBe(true);
  expect(chatInput.disabled).toBe(true);
  expectNothingLeft();
});

it('tells the player while the server cannot be reached', () => {
  document.querySelector<HTMLButtonElement>('#field button')?.click();
  listener.onClose(false);
  expect(field.textContent).toContain('The server is full or down.');
  listener.onOpen();
  expect(field.textContent).not.toContain('The server is full or down.');
  expect(field.textContent).toContain('Waiting for an opponent.');
});

it('stops waiting when nobody comes', () => {
  join();
  listener.onMessage({ type: 'idle' });
  expect(connection.aborted).toBe(true);
  expect(field.textContent).toContain('No opponent came.');
  vi.advanceTimersByTime(1000);
  expect(document.activeElement?.textContent).toBe('Play again');
});

it('disconnects when the player quits during a duel', () => {
  join();
  startDuel();
  vi.advanceTimersByTime(2000);
  quit();
  expect(connection.aborted).toBe(true);
  expectNothingLeft();
});

it('offers another duel after a win', () => {
  join();
  startDuel();
  vi.advanceTimersByTime(2000);
  listener.onMessage({ type: 'win' });
  expect(connection.aborted).toBe(true);
  expect(chatInput.disabled).toBe(true);
  expect(field.textContent).toContain('You win.');
  vi.advanceTimersByTime(1000);
  expect(document.activeElement?.textContent).toBe('Play again');
});

it('offers another duel when the connection is lost', () => {
  join();
  startDuel();
  listener.onClose(true);
  expect(field.textContent).toContain('Connection lost.');
  vi.advanceTimersByTime(1000);
  expect(field.textContent).toContain('Play again');
});

const press = (key: string) =>
  (document.activeElement ?? document).dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );

it('goes back with Escape while nobody is there to fight', () => {
  join();
  press('Escape');
  expect(onExit).toHaveBeenCalledOnce();
});

it('asks before it leaves a duel, which goes on in the meantime', () => {
  join();
  startDuel();
  press('Escape');
  expect(field.textContent).toContain('Leave the duel?');
  expect(onExit).not.toHaveBeenCalled();
  const before = field.textContent;
  vi.advanceTimersByTime(2000);
  expect(field.textContent).not.toBe(before);
  press('Escape');
  expect(field.textContent).not.toContain('Leave the duel?');
});

it('closes the question when the duel ends', () => {
  join();
  startDuel();
  press('Escape');
  listener.onMessage({ type: 'win' });
  expect(field.textContent).not.toContain('Leave the duel?');
  expect(field.textContent).toContain('You win.');
});

it('starts chatting with Enter and stops with Escape', () => {
  join();
  startDuel();
  press('Enter');
  expect(document.activeElement).toBe(chatInput);
  chatInput.value = 'Hello';
  press('Escape');
  expect(chatInput.value).toBe('');
  expect(document.activeElement).toBe(document.body);
  expect(field.textContent).not.toContain('Leave the duel?');
  expect(send.mock.calls.filter(([{ type }]) => type === 'chat')).toEqual([]);
});

it('exchanges actions and chat with the server', () => {
  join();
  listener.onMessage({ type: 'duelists', count: 2 });
  expect(document.querySelector('#duelists')?.textContent).toBe('Duelists: 2');
  startDuel();
  press('a');
  vi.advanceTimersByTime(200);
  const actions = send.mock.calls.map(([message]) => message);
  expect(actions[0]).toMatchObject({ type: 'action', action: { command: 'attack' } });
  press('Enter');
  chatInput.value = 'Hello';
  chatInput.form?.requestSubmit();
  expect(send).toHaveBeenLastCalledWith({ type: 'chat', text: 'Hello' });
  listener.onMessage({ type: 'chat', text: 'Good luck' });
  expect(field.textContent).toContain('Good luck');
});
