import { expect, it } from 'vitest';
import { parseOrigin } from './origin.ts';

it('accepts only websites', () => {
  expect(parseOrigin('https://example.com/game/')).toBe('https://example.com');
  expect(parseOrigin('http://localhost:8080')).toBe('http://localhost:8080');
  for (const value of ['', '*', 'example.com', 'localhost:8080', 'wss://example.com']) {
    expect(() => parseOrigin(value)).toThrow('https://example.com');
  }
});
