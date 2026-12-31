// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { embedServerUrl, parseServerUrl, readServerUrl } from './online-server.ts';

const page = readFileSync('src/client/index.html', 'utf8');
const parse = (html: string) => new DOMParser().parseFromString(html, 'text/html');

it('accepts only web servers', () => {
  expect(parseServerUrl('http://localhost:8080/')).toBe('http://localhost:8080');
  expect(parseServerUrl('https://example.com')).toBe('https://example.com');
  expect(parseServerUrl(undefined)).toBeNull();
  expect(parseServerUrl('')).toBeNull();
  expect(() => parseServerUrl('localhost:8080')).toThrow('ONLINE_SERVER_URL');
  expect(() => parseServerUrl('8080')).toThrow('ONLINE_SERVER_URL');
});

it('passes the URL to the page', () => {
  expect(readServerUrl(parse(page))).toBeNull();
  const url = 'http://localhost:8080';
  expect(readServerUrl(parse(embedServerUrl(page, url)))).toBe(url);
  expect(readServerUrl(parse(embedServerUrl(page, 'http://a"b&$&')))).toBe('http://a"b&$&');
});

it('rejects a page without a place for the URL', () => {
  expect(() => embedServerUrl('<html></html>', 'http://localhost:8080')).toThrow();
});
