import { type Server, createServer } from 'node:http';
import { type AddressInfo, connect as connectTcp } from 'node:net';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/messages.ts';
import { GameServer, MAX_MESSAGE_BYTES } from './game-server.ts';
import { acceptPlayers } from './node-connections.ts';

let server: Server;
let port: number;
let webSockets: WebSocket[] = [];

beforeEach(async () => {
  server = createServer();
  acceptPlayers(server, new GameServer(new Set()));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  for (const webSocket of webSockets) webSocket.terminate();
  webSockets = [];
  await new Promise((resolve) => server.close(resolve));
});

/** Connects and records what happens. */
function connect(origin = `http://127.0.0.1:${port}`) {
  const webSocket = new WebSocket(`ws://127.0.0.1:${port}/online-duel?ship=white`, { origin });
  webSockets.push(webSocket);
  const types: ServerMessage['type'][] = [];
  const events: string[] = [];
  webSocket.on('message', (data) => {
    types.push((JSON.parse(data.toString()) as ServerMessage).type);
  });
  webSocket.on('error', ({ message }) => events.push(message));
  webSocket.on('close', () => events.push('close'));
  return { webSocket, types, events };
}

it('carries messages both ways and reports who leaves', async () => {
  const a = connect();
  await expect.poll(() => a.types).toEqual(['duelists']);
  const b = connect();
  await expect.poll(() => a.types).toEqual(['duelists', 'duelists', 'ready']);
  b.webSocket.send(JSON.stringify({ type: 'chat', text: 'Hello' }));
  await expect.poll(() => a.types.at(-1)).toBe('chat');
  b.webSocket.close();
  await expect.poll(() => a.types.slice(-2)).toEqual(['win', 'duelists']);
});

it('refuses a connection with the status', async () => {
  const { events } = connect('https://b.example');
  await expect.poll(() => events).toEqual(['Unexpected server response: 403', 'close']);
});

it('closes only the connection that sends too much', async () => {
  const [a, b] = [connect(), connect()];
  await expect.poll(() => b.types).toContain('ready');
  a.webSocket.send('a'.repeat(MAX_MESSAGE_BYTES + 1));
  await expect.poll(() => a.events).toEqual(['close']);
  await expect.poll(() => b.types).toContain('win');
  expect(b.events).toEqual([]);
});

it('survives a refused connection that breaks off', async () => {
  const tcp = connectTcp(port, '127.0.0.1');
  tcp.on('error', () => undefined);
  tcp.write('GET / HTTP/1.1\r\nHost: a\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n', () =>
    tcp.resetAndDestroy(),
  );
  await new Promise((resolve) => tcp.on('close', resolve));
  const a = connect();
  await expect.poll(() => a.types).toEqual(['duelists']);
});
