import type { IncomingMessage } from 'node:http';
import { expect, it } from 'vitest';
import { isFromAllowedOrigin, parseAllowedOrigins } from './allowed-origins.ts';

it('parses a list of origins', () => {
  expect([...parseAllowedOrigins()]).toEqual([]);
  expect([...parseAllowedOrigins('https://a.example/, http://b.example:81,')]).toEqual([
    'https://a.example',
    'http://b.example:81',
  ]);
  expect(() => parseAllowedOrigins('*')).toThrow();
});

it.each([
  ['https://a.example', true],
  ['https://game.example', true],
  ['http://a.example', false],
  ['https://a.example:81', false],
  ['https://a.example.evil.example', false],
  ['https://game.example:81', false],
  ['null', false],
  [undefined, false],
])('judges the origin %s', (origin, expected) => {
  const request = { headers: { origin, host: 'game.example' } } as IncomingMessage;
  expect(isFromAllowedOrigin(request, parseAllowedOrigins('https://a.example'))).toBe(expected);
});
