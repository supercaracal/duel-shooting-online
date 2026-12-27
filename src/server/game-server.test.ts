import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { type Socket, io } from 'socket.io-client';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { ClientToServerEvents, ServerToClientEvents } from '../shared/messages.ts';
import { type GameServer, startGameServer } from './game-server.ts';

type Client = Socket<ServerToClientEvents, ClientToServerEvents>;

let server: GameServer;
let url: string;
let clients: Client[] = [];

beforeEach(async () => {
  const httpServer = createServer();
  // The first player gets White Demon and the second one Red Comet.
  const draws = [0, 0.01];
  server = startGameServer(httpServer, () => draws.shift() ?? Math.random());
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  for (const client of clients) client.disconnect();
  clients = [];
  await server.close();
});

/** Connects and records everything the server sends. */
async function connect() {
  const client: Client = io(url, { forceNew: true, reconnection: false });
  clients.push(client);
  const received: [event: string, data?: unknown][] = [];
  client.onAny((event: string, data?: unknown) => received.push([event, data]));
  const all = (event: string) => received.filter(([name]) => name === event).map(([, data]) => data);
  await expect.poll(() => all('duelists').length).toBeGreaterThan(0);
  return { client, all };
}

const wait = { command: 'wait', state: { hitPoint: 50, left: 10, reload: 0 } };
const redWait = {
  command: 'wait',
  state: {
    ...wait.state,
    red: { barrier: { isActive: false, height: 20, isBroken: false }, funnels: [], dodgeCooldown: 0 },
  },
};

it('pairs two players and relays actions to the opponent only', async () => {
  const [a, b, waiting] = [await connect(), await connect(), await connect()];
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
