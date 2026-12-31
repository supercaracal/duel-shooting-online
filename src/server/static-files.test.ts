import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type Server, createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { serveFiles } from './static-files.ts';

let root: string;
let server: Server;
let port: number;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'static-files-'));
  mkdirSync(join(root, 'public/assets'), { recursive: true });
  writeFileSync(join(root, 'secret.html'), 'secret');
  writeFileSync(join(root, 'public/index.html'), 'top');
  writeFileSync(join(root, 'public/assets/main.js'), 'script');
  writeFileSync(join(root, 'public/assets/hit.mp3'), '0123456789');
  server = createServer(serveFiles(join(root, 'public')));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
  rmSync(root, { recursive: true });
});

/** Unlike fetch, this sends the path as it is, without resolving "..". */
function get(path: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{
    status?: number;
    type?: string;
    range?: string;
    cache?: string;
    body: string;
  }>((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, headers, method, agent: false });
    req.on('error', reject);
    req.on('response', async (res) => {
      let body = '';
      for await (const chunk of res) body += chunk;
      resolve({
        status: res.statusCode,
        type: res.headers['content-type'],
        range: res.headers['content-range'],
        cache: res.headers['cache-control'],
        body,
      });
    });
    req.end();
  });
}

it('serves files with their content types', async () => {
  const html = { status: 200, type: 'text/html; charset=utf-8', body: 'top' };
  expect(await get('/')).toMatchObject(html);
  expect(await get('/index.html?a=b')).toMatchObject(html);
  expect(await get('/assets/main.js')).toMatchObject({
    status: 200,
    type: 'text/javascript; charset=utf-8',
    body: 'script',
  });
  expect(await get('/', {}, 'HEAD')).toMatchObject({ ...html, body: '' });
});

it.each(['/missing.html', '/assets', '/../secret.html', '/%2e%2e/secret.html', '//secret.html'])(
  'does not find %s',
  async (path) => {
    expect(await get(path)).toMatchObject({ status: 404, body: 'Not Found' });
  },
);

it('lets browsers keep only the files with hashed names', async () => {
  const cache = 'public, max-age=31536000, immutable';
  expect(await get('/assets/main.js')).toMatchObject({ status: 200, cache });
  expect(await get('/')).toMatchObject({ status: 200, cache: undefined });
  expect(await get('/assets/missing.js')).toMatchObject({ status: 404, cache: undefined });
});

it('rejects other methods', async () => {
  expect(await get('/', {}, 'POST')).toMatchObject({ status: 405 });
});

it.each([
  ['bytes=0-1', '01', 'bytes 0-1/10'],
  ['bytes=7-', '789', 'bytes 7-9/10'],
  ['bytes=8-99', '89', 'bytes 8-9/10'],
  ['bytes=-3', '789', 'bytes 7-9/10'],
  ['bytes=-99', '0123456789', 'bytes 0-9/10'],
])('serves the range %s', async (range, body, contentRange) => {
  expect(await get('/assets/hit.mp3', { range })).toEqual({
    status: 206,
    type: 'audio/mpeg',
    range: contentRange,
    cache: 'public, max-age=31536000, immutable',
    body,
  });
});

it.each(['bytes=10-', 'bytes=-0'])('cannot satisfy the range %s', async (range) => {
  expect(await get('/assets/hit.mp3', { range })).toMatchObject({
    status: 416,
    range: 'bytes */10',
  });
});

it.each(['bytes=-', 'bytes=5-2', 'bytes=0-1,3-4', 'lines=0-1'])(
  'ignores the range %s',
  async (range) => {
    expect(await get('/assets/hit.mp3', { range })).toMatchObject({
      status: 200,
      body: '0123456789',
    });
  },
);

it('sends the whole file when the range has a condition', async () => {
  const headers = { range: 'bytes=0-1', 'if-range': '"old"' };
  expect(await get('/assets/hit.mp3', headers)).toMatchObject({ status: 200, body: '0123456789' });
});

it('puts the URL of the online mode in the page only', async () => {
  const meta = (url: string) => `<meta name="online-server-url" content="${url}" />`;
  mkdirSync(join(root, 'online'));
  writeFileSync(join(root, 'online/index.html'), meta(''));
  const online = createServer(serveFiles(join(root, 'online'), 'http://localhost:8080'));
  await new Promise<void>((resolve) => online.listen(0, '127.0.0.1', resolve));
  const response = await fetch(`http://127.0.0.1:${(online.address() as AddressInfo).port}/`);
  expect(await response.text()).toBe(meta('http://localhost:8080'));
  await new Promise((resolve) => online.close(resolve));
});

it('starts without a build', () => {
  expect(() => serveFiles(join(root, 'missing'))).not.toThrow();
});
