import { type Server, createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ONLINE_STATUS_PATH } from '../shared/online-status.ts';
import { withOnlineStatus } from './online-status.ts';

let server: Server;
let url: string;

beforeAll(async () => {
  server = createServer(
    withOnlineStatus((_req, res) => res.writeHead(404).end(), new Set(['https://a.example'])),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

it('answers only the path of the status', async () => {
  expect((await fetch(url + ONLINE_STATUS_PATH)).status).toBe(204);
  expect((await fetch(`${url}/`)).status).toBe(404);
});

it.each([
  ['https://a.example', 204, 'https://a.example'],
  ['https://b.example', 403, null],
])('answers a page of %s with %i', async (origin, status, allowed) => {
  const response = await fetch(url + ONLINE_STATUS_PATH, { headers: { origin } });
  expect(response.status).toBe(status);
  expect(response.headers.get('access-control-allow-origin')).toBe(allowed);
  expect(response.headers.get('vary')).toBe('Origin');
});
