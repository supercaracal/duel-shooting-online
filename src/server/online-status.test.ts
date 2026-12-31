import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, it } from 'vitest';
import { ONLINE_STATUS_PATH } from '../shared/online-status.ts';
import { withOnlineStatus } from './online-status.ts';

it('answers only the path of the status', async () => {
  const server = createServer(withOnlineStatus((_req, res) => res.writeHead(404).end()));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  expect((await fetch(url + ONLINE_STATUS_PATH)).status).toBe(204);
  expect((await fetch(`${url}/`)).status).toBe(404);
  await new Promise((resolve) => server.close(resolve));
});
