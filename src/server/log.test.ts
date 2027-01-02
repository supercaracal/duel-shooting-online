import { afterEach, expect, it, vi } from 'vitest';
import { type LogEvent, logToCloudflare, logToConsole } from './log.ts';

const player = { player: '1', address: '192.0.2.1', ship: 'navy' } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

it.each<['info' | 'warn', LogEvent]>([
  ['info', { event: 'join', ...player }],
  ['info', { event: 'expel', reason: 'silent', ...player }],
  ['info', { event: 'expel', reason: 'idle', ...player }],
  ['warn', { event: 'expel', reason: 'unfair', ...player }],
  ['warn', { event: 'refuse', status: 429, address: '192.0.2.1' }],
])('logs with the level %s: %o', (level, event) => {
  const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const logWithLevel = vi.spyOn(console, level).mockImplementation(() => undefined);

  logToConsole(event);
  expect(JSON.parse(log.mock.lastCall?.[0])).toEqual({ time: expect.any(String), level, ...event });

  logToCloudflare(event);
  const line = JSON.parse(logWithLevel.mock.lastCall?.[0]);
  expect(line).toEqual({ level, message: expect.any(String), ...event });
  expect(JSON.parse(line.message)).toEqual(event);
});
