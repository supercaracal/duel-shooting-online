import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Socket, io } from 'socket.io-client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ShipColor } from '../game/ship.ts';
import type { ClientToServerEvents, Entry, ServerToClientEvents } from '../shared/messages.ts';
import { type GameServer, startGameServer } from './game-server.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer;
let url: string;
let clients: Client[] = [];

const start = async (maxConnections?: number) => {
  const httpServer = createServer();
  server = startGameServer(httpServer, new Set(['https://a.example']), maxConnections);
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
};

beforeEach(() => start());

afterEach(async () => {
  for (const client of clients) client.disconnect();
  clients = [];
  await server.close();
});

const open = (auth: object, origin = url, transport: 'websocket' | 'polling' = 'websocket') => {
  const client: Client = io(url, {
    auth,
    forceNew: true,
    reconnection: false,
    transports: [transport],
    extraHeaders: origin ? { origin } : {},
  });
  clients.push(client);
  return client;
};

/** Connects and records everything the server sends. */
async function connect(ship: ShipColor = 'white') {
  const auth: Entry = { ship };
  const client = open(auth);
  const received: [event: string, data?: unknown][] = [];
  client.onAny((event: string, data?: unknown) => received.push([event, data]));
  const all = (event: string) =>
    received.filter(([name]) => name === event).map(([, data]) => data);
  await expect.poll(() => all('duelists').length).toBeGreaterThan(0);
  return { client, all };
}

const wait = { command: 'wait', state: { hitPoint: 50, left: 10, reload: 0 } };
const redWait = {
  command: 'wait',
  state: {
    ...wait.state,
    red: {
      barrier: { isActive: false, height: 20, isBroken: false },
      drones: [],
      dodgeCooldown: 0,
      droneAmmo: 5,
      droneCooldown: 0,
    },
  },
};

it('pairs two players and relays actions to the opponent only', async () => {
  const [a, b, waiting] = [await connect('white'), await connect('red'), await connect()];
  await expect.poll(() => a.all('ready')).toHaveLength(1);
  await expect.poll(() => b.all('ready')).toEqual([{ ship: 'red', enemy: 'white' }]);
  expect(a.all('ready')).toEqual([{ ship: 'white', enemy: 'red' }]);
  expect(waiting.all('ready')).toEqual([]);

  b.client.emit('action', { command: 'wait' });
  b.client.emit('action', redWait);
  await expect.poll(() => a.all('action')).toEqual([redWait]);
  expect(b.all('action')).toEqual([]);
  expect(waiting.all('action')).toEqual([]);
});

it.each([
  ['an allowed origin', 'https://a.example', 'websocket', 'connect'],
  ['another origin', 'https://b.example', 'websocket', 'connect_error'],
  ['no origin', '', 'websocket', 'connect_error'],
  ['an allowed origin by polling', 'https://a.example', 'polling', 'connect_error'],
] as const)('answers a connection from %s', async (_name, origin, transport, expected) => {
  const client = open({ ship: 'white' }, origin, transport);
  const events: string[] = [];
  client.on('connect', () => events.push('connect'));
  client.on('connect_error', () => events.push('connect_error'));
  await expect.poll(() => events).toEqual([expected]);
});

it('turns players away while it is full', async () => {
  await server.close();
  await start(2);
  const [a] = [await connect(), await connect()];
  const refused = open({ ship: 'white' });
  const onError = vi.fn();
  refused.on('connect_error', onError);
  await expect.poll(() => onError.mock.calls.length).toBe(1);
  expect(a.all('duelists')).toEqual([1, 2]);

  a.client.disconnect();
  await expect.poll(() => server.engine.clientsCount).toBe(1);
  await connect();
});

it('lets two players use the same ship', async () => {
  const [a, b] = [await connect('red'), await connect('red')];
  for (const { all } of [a, b]) {
    await expect.poll(() => all('ready')).toEqual([{ ship: 'red', enemy: 'red' }]);
  }
});

it.each([[{}], [{ ship: 'toString' }], [{ ship: ['red'] }]])(
  'turns away a player without a valid ship (%j)',
  async (auth) => {
    const client = open(auth);
    const onDisconnect = vi.fn();
    client.on('disconnect', onDisconnect);
    await expect.poll(() => onDisconnect.mock.calls.length).toBe(1);
    const a = await connect();
    expect(a.all('duelists')).toEqual([1]);
    expect(a.all('ready')).toEqual([]);
  },
);

it('tells the opponent that they won when a player leaves', async () => {
  const [a, b] = [await connect(), await connect()];
  a.client.disconnect();
  await expect.poll(() => b.all('win')).toHaveLength(1);
  await expect.poll(() => b.all('duelists').at(-1)).toBe(1);
});

it('does not pair a player who has left while waiting', async () => {
  const gone = await connect();
  gone.client.disconnect();
  await expect.poll(() => server.of('/').sockets.size).toBe(0);
  const a = await connect();
  expect(a.all('ready')).toEqual([]);
  const b = await connect();
  await expect.poll(() => a.all('ready')).toHaveLength(1);
  await expect.poll(() => b.all('ready')).toHaveLength(1);
});

it('survives malformed messages and actions sent before the match', async () => {
  const a = await connect();
  a.client.emit('action', wait);
  a.client.emit('action', null);
  a.client.emit('chat', { html: '<b>' });
  a.client.emit('chat', 'still here');
  await expect.poll(() => a.all('chat')).toEqual(['still here']);
});

it('sends chat to everyone but limits the rate', async () => {
  const [a, b] = [await connect(), await connect()];
  a.client.emit('chat', '<b>first</b>');
  a.client.emit('chat', 'too soon');
  b.client.emit('chat', 'second');
  for (const { all } of [a, b]) {
    await expect.poll(() => all('chat').toSorted()).toEqual(['<b>first</b>', 'second']);
  }
});
