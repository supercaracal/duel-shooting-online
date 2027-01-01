import { createServer } from 'node:http';
import { type AddressInfo, connect as connectTcp } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestHarness } from 'wrangler';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/messages.ts';
import { ONLINE_STATUS_PATH } from '../shared/paths.ts';
import { GameServer, MAX_MESSAGE_BYTES } from './game-server.ts';
import { acceptPlayers } from './node-connections.ts';
import { withOnlineStatus } from './node-online-status.ts';

const ALLOWED_ORIGIN = 'https://a.example';

interface RunningServer {
  port: number;
  stop: () => Promise<unknown>;
}

async function startNode(): Promise<RunningServer> {
  const allowedOrigins = new Set([ALLOWED_ORIGIN]);
  const server = createServer(
    withOnlineStatus((_req, res) => res.writeHead(404).end(), allowedOrigins),
  );
  acceptPlayers(server, new GameServer(allowedOrigins));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    port: (server.address() as AddressInfo).port,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}

async function startCloudflare(): Promise<RunningServer> {
  const server = createTestHarness({
    workers: [{ configPath: 'wrangler.jsonc', vars: { ALLOWED_ORIGINS: ALLOWED_ORIGIN } }],
  });
  const { url } = await server.listen();
  return { port: Number(url.port), stop: () => server.close() };
}

let port: number;
let stop: RunningServer['stop'];
let webSockets: WebSocket[] = [];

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

describe.each([
  ['Node.js', startNode],
  ['Cloudflare', startCloudflare],
])('%s', (_name, start) => {
  beforeEach(async () => {
    ({ port, stop } = await start());
  }, 30_000);

  afterEach(async () => {
    for (const webSocket of webSockets) webSocket.terminate();
    webSockets = [];
    await stop();
  });

  it('answers only the path of the status', async () => {
    const url = `http://127.0.0.1:${port}`;
    expect((await fetch(url + ONLINE_STATUS_PATH)).status).toBe(204);
    expect((await fetch(`${url}/`)).status).toBe(404);
  });

  it.each([
    [ALLOWED_ORIGIN, 204, ALLOWED_ORIGIN],
    ['https://b.example', 403, null],
  ])('answers a page of %s with %i', async (origin, status, allowed) => {
    const response = await fetch(`http://127.0.0.1:${port}${ONLINE_STATUS_PATH}`, {
      headers: { origin },
    });
    expect(response.status).toBe(status);
    expect(response.headers.get('access-control-allow-origin')).toBe(allowed);
    expect(response.headers.get('vary')).toBe('Origin');
  });

  it('accepts a page on another allowed origin', async () => {
    const { types } = connect(ALLOWED_ORIGIN);
    await expect.poll(() => types).toEqual(['duelists']);
  });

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

  it.each([
    ['text', 'x'],
    ['binary', Buffer.from('x')],
  ])('closes only the connection that floods the server with %s messages', async (_, data) => {
    const [a, b] = [connect(), connect()];
    await expect.poll(() => b.types).toContain('ready');
    for (let i = 0; i < 1000; i += 1) a.webSocket.send(data);
    await expect.poll(() => a.events).toContain('close');
    await expect.poll(() => b.types).toContain('win');
    expect(b.events).toEqual([]);
  });

  it('survives a refused connection that breaks off', async () => {
    const tcp = connectTcp(port, '127.0.0.1');
    tcp.on('error', () => undefined);
    tcp.write(
      'GET / HTTP/1.1\r\nHost: a\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n',
      () => tcp.resetAndDestroy(),
    );
    await new Promise((resolve) => tcp.on('close', resolve));
    const a = connect();
    await expect.poll(() => a.types).toEqual(['duelists']);
  });
});

it('limits the connections per IP address on Cloudflare', async () => {
  ({ port, stop } = await startCloudflare());
  try {
    const join = (address: string) => {
      const webSocket = new WebSocket(`ws://127.0.0.1:${port}/online-duel?ship=white`, {
        origin: ALLOWED_ORIGIN,
        // Cloudflare overwrites it, but the local server does not.
        headers: { 'CF-Connecting-IP': address },
      });
      webSockets.push(webSocket);
      return new Promise((resolve) => {
        webSocket.on('open', () => resolve('open'));
        webSocket.on('error', ({ message }) => resolve(message));
      });
    };
    for (let i = 0; i < 10; i += 1) expect(await join('192.0.2.1')).toBe('open');
    expect(await join('192.0.2.1')).toBe('Unexpected server response: 429');
    expect(await join('192.0.2.2')).toBe('open');
  } finally {
    for (const webSocket of webSockets) webSocket.terminate();
    webSockets = [];
    await stop();
  }
}, 30_000);
