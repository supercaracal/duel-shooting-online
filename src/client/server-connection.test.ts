// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { connectToServer } from './server-connection.ts';

/** Stands in for the one of the browser. */
class FakeWebSocket extends EventTarget {
  static readonly OPEN = 1;
  static readonly all: FakeWebSocket[] = [];
  readonly url: string;
  readonly send = vi.fn<(data: string) => void>();
  readonly close = vi.fn();
  readyState = 0;

  constructor(url: string) {
    super();
    this.url = url;
    FakeWebSocket.all.push(this);
  }

  open(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  receive(message: object): void {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
  }

  lose(): void {
    this.readyState = 3;
    this.dispatchEvent(new Event('close'));
  }
}

const listener = { onOpen: vi.fn(), onMessage: vi.fn(), onClose: vi.fn() };
let quitting: AbortController;
let send: ReturnType<typeof connectToServer>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebSocket', FakeWebSocket);
  FakeWebSocket.all.length = 0;
  for (const mock of Object.values(listener)) mock.mockReset();
  quitting = new AbortController();
  send = connectToServer('red', listener, quitting.signal);
});

afterEach(() => {
  quitting.abort();
  expect(vi.getTimerCount()).toBe(0);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const latest = () => FakeWebSocket.all.at(-1) as FakeWebSocket;

it('sends and receives messages', () => {
  expect(latest().url).toBe(`ws://${location.host}/online-duel?ship=red`);
  send({ type: 'chat', text: 'too early' });
  latest().open();
  expect(listener.onOpen).toHaveBeenCalledOnce();
  send({ type: 'chat', text: 'Hello' });
  expect(latest().send.mock.calls).toEqual([['{"type":"chat","text":"Hello"}']]);
  latest().receive({ type: 'win' });
  expect(listener.onMessage.mock.calls).toEqual([[{ type: 'win' }]]);
});

it('answers pings by itself', () => {
  latest().open();
  latest().receive({ type: 'ping' });
  expect(latest().send.mock.calls).toEqual([['{"type":"pong"}']]);
  expect(listener.onMessage).not.toHaveBeenCalled();
});

it('tries again until it is connected', () => {
  latest().lose();
  expect(listener.onClose.mock.calls).toEqual([[false]]);
  vi.advanceTimersByTime(1000);
  expect(FakeWebSocket.all).toHaveLength(2);
  latest().open();
  latest().lose();
  expect(listener.onClose).toHaveBeenLastCalledWith(true);
  vi.advanceTimersByTime(1000);
  expect(FakeWebSocket.all).toHaveLength(3);
});

it('tries less and less often while the server is down', () => {
  for (let elapsed = 0; elapsed < 3_600_000; elapsed += 1000) {
    if (!listener.onClose.mock.calls[FakeWebSocket.all.length - 1]) latest().lose();
    vi.advanceTimersByTime(1000);
  }
  expect(FakeWebSocket.all.length).toBeGreaterThan(50);
  expect(FakeWebSocket.all.length).toBeLessThan(140);
});

it('gives up a connection on which nothing arrives', () => {
  const first = latest();
  first.open();
  vi.advanceTimersByTime(40_000);
  first.receive({ type: 'ping' });
  vi.advanceTimersByTime(45_000);
  expect(listener.onClose).not.toHaveBeenCalled();
  vi.advanceTimersByTime(45_000);
  expect(first.close).toHaveBeenCalledOnce();
  expect(listener.onClose.mock.calls).toEqual([[true]]);
  // The browser reports the end much later.
  first.lose();
  expect(listener.onClose).toHaveBeenCalledOnce();
});

it('closes the connection when it is aborted', () => {
  latest().open();
  quitting.abort();
  expect(latest().close).toHaveBeenCalledOnce();
  latest().lose();
  expect(listener.onClose).not.toHaveBeenCalled();
});

it('does not try again when it is aborted in the meantime', () => {
  listener.onClose.mockImplementation(() => quitting.abort());
  latest().lose();
  vi.advanceTimersByTime(10_000);
  expect(FakeWebSocket.all).toHaveLength(1);
});
