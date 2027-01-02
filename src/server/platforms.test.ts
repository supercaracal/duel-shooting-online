import { createServer } from 'node:http';
import { type AddressInfo, type Socket, connect as connectTcp } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestHarness } from 'wrangler';
import { WebSocket } from 'ws';
import type { ServerMessage } from '../shared/messages.ts';
import { ONLINE_STATUS_PATH } from '../shared/paths.ts';
import { GameServer, MAX_MESSAGE_BYTES } from './game-server.ts';
import type { LogEvent } from './log.ts';
import { acceptPlayers } from './node-connections.ts';
import { withOnlineStatus } from './node-online-status.ts';

const ALLOWED_ORIGIN = 'https://a.example';

const nodeLog: LogEvent[] = [];

interface RunningServer {
  port: number;
  stop: () => Promise<unknown>;
}

async function startNode(): Promise<RunningServer> {
  const allowedOrigins = new Set([ALLOWED_ORIGIN]);
  const server = createServer(
    withOnlineStatus((_req, res) => res.writeHead(404).end(), allowedOrigins),
  );
  acceptPlayers(server, new GameServer(allowedOrigins, (event) => nodeLog.push(event)));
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
  });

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

  it.each([
    ['text', 'a'.repeat(MAX_MESSAGE_BYTES + 1)],
    ['text of multibyte characters', 'あ'.repeat(MAX_MESSAGE_BYTES / 2)],
    ['binary', Buffer.alloc(MAX_MESSAGE_BYTES + 1)],
  ])('closes only the connection that sends too much %s', async (_, data) => {
    const [a, b] = [connect(), connect()];
    await expect.poll(() => b.types).toContain('ready');
    a.webSocket.send(data);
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

it('logs the address of the socket on Node.js, not a forged header', async () => {
  ({ port, stop } = await startNode());
  nodeLog.length = 0;
  const webSocket = new WebSocket(`ws://127.0.0.1:${port}/online-duel?ship=white`, {
    origin: ALLOWED_ORIGIN,
    headers: { 'X-Forwarded-For': '192.0.2.1', 'CF-Connecting-IP': '192.0.2.1' },
  });
  try {
    await expect
      .poll(() => nodeLog)
      .toEqual([{ event: 'join', player: '1', address: '127.0.0.1', ship: 'white' }]);
  } finally {
    webSocket.terminate();
    await stop();
  }
});

/**
 * A WebSocket over a plain TCP socket that never answers the closing, unlike a real client.
 * Sends the given number of messages and resolves once the server closes.
 */
function floodAndStay(address: string, messages: number): Promise<Socket> {
  const tcp = connectTcp(port, '127.0.0.1');
  tcp.on('error', () => undefined);
  let received = Buffer.alloc(0);
  let hasSent = false;
  tcp.write(
    'GET /online-duel?ship=white HTTP/1.1\r\nHost: a\r\nConnection: Upgrade\r\n' +
      'Upgrade: websocket\r\nSec-WebSocket-Version: 13\r\n' +
      `Sec-WebSocket-Key: ${Buffer.alloc(16).toString('base64')}\r\n` +
      `Origin: ${ALLOWED_ORIGIN}\r\nCF-Connecting-IP: ${address}\r\n\r\n`,
  );
  return new Promise((resolve) => {
    tcp.on('data', (chunk: Buffer) => {
      received = Buffer.concat([received, chunk]);
      const end = received.indexOf('\r\n\r\n');
      if (end < 0) return;
      if (!hasSent) {
        // A final text frame of one byte, masked with zeros, which leaves the byte as it is.
        const frame = Buffer.from([0x81, 0x81, 0, 0, 0, 0, 0x78]);
        tcp.write(Buffer.concat(Array<Buffer>(messages).fill(frame)));
        hasSent = true;
      }
      // The start of a close frame. The messages of this server are ASCII, without this byte.
      if (received.subarray(end + 4).includes(0x88)) resolve(tcp);
    });
  });
}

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

    const stayers: Socket[] = [];
    for (let i = 0; i < 10; i += 1) stayers.push(await floodAndStay('192.0.2.3', 400));
    expect(await join('192.0.2.3')).toBe('Unexpected server response: 429');
    for (const tcp of stayers) tcp.destroy();
    await expect.poll(() => join('192.0.2.3')).toBe('open');

    // A client that answers the closing frees its place.
    for (let i = 0; i < 10; i += 1) {
      expect(await join('192.0.2.4')).toBe('open');
      webSockets.at(-1)?.send('x'.repeat(MAX_MESSAGE_BYTES + 1));
    }
    await expect.poll(() => join('192.0.2.4')).toBe('open');
  } finally {
    for (const webSocket of webSockets) webSocket.terminate();
    webSockets = [];
    await stop();
  }
});
