import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ShipColor } from '../game/ship.ts';
import type { ServerMessage } from '../shared/messages.ts';
import { GameServer } from './game-server.ts';
import type { LogEvent } from './log.ts';

let server: GameServer;
let logged: LogEvent[];
const log = (event: LogEvent) => logged.push(event);

beforeEach(() => {
  vi.useFakeTimers();
  logged = [];
  server = new GameServer(new Set(['https://a.example']), log, 3);
});

afterEach(() => {
  vi.useRealTimers();
});

/** Joins and records everything the server sends. */
function join(ship: ShipColor = 'white', address?: string) {
  const received: ServerMessage[] = [];
  const close = vi.fn();
  const { receive, leave, expel } = server.join(
    { send: (data) => received.push(JSON.parse(data) as ServerMessage), close },
    ship,
    address,
  );
  return {
    close,
    leave,
    expel,
    receive,
    send: (message: unknown) => receive(JSON.stringify(message)),
    all: (type: ServerMessage['type']) => received.filter((message) => message.type === type),
  };
}

const wait = { command: 'wait', state: { hitPoint: 50, left: 10, reload: 0 } };
const redWait = {
  command: 'wait',
  state: {
    ...wait.state,
    red: {
      barrier: { isActive: false, height: 20, isBroken: false },
      drones: [],
      dodgeCooldown: 0,
      droneAmmo: 5,
      droneCooldown: 0,
    },
  },
};
const chat = (text: unknown) => ({ type: 'chat', text });

it('pairs two players and relays actions to the opponent only', () => {
  const [a, b, waiting] = [join('white'), join('red'), join()];
  expect(a.all('ready')).toEqual([{ type: 'ready', match: { ship: 'white', enemy: 'red' } }]);
  expect(b.all('ready')).toEqual([{ type: 'ready', match: { ship: 'red', enemy: 'white' } }]);
  expect(waiting.all('ready')).toEqual([]);

  b.send({ type: 'action', action: { command: 'wait' } });
  b.send({ type: 'action', action: redWait });
  expect(a.all('action')).toEqual([{ type: 'action', action: redWait }]);
  expect(b.all('action')).toEqual([]);
  expect(waiting.all('action')).toEqual([]);
});

it('lets two players use the same ship', () => {
  for (const { all } of [join('red'), join('red')]) {
    expect(all('ready')).toEqual([{ type: 'ready', match: { ship: 'red', enemy: 'red' } }]);
  }
});

it.each([
  ['a player', {}, 'red'],
  ['another website', { origin: 'https://b.example' }, 403],
  ['a program without an origin', { origin: undefined }, 403],
  ['another path', { url: '/?ship=red' }, 404],
  ['no path', { url: undefined }, 404],
  ['no ship', { url: '/online-duel' }, 400],
  ['an unknown ship', { url: '/online-duel?ship=toString' }, 400],
])('admits or refuses %s', (_name, change, expected) => {
  const request = {
    url: '/online-duel?ship=red',
    origin: 'https://a.example',
    host: 'b',
    ...change,
  };
  expect(server.admit(request)).toBe(expected);
});

it('refuses players while it is full', () => {
  const request = { url: '/online-duel?ship=red', origin: 'https://a.example' };
  const [a] = [join(), join(), join()];
  expect(server.admit(request)).toBe(503);
  a.leave();
  expect(server.admit(request)).toBe('red');
});

it('tells the opponent that they won when a player leaves', () => {
  const [a, b] = [join(), join()];
  a.leave();
  a.leave();
  expect(b.all('win')).toHaveLength(1);
  expect(b.all('duelists')).toEqual([
    { type: 'duelists', count: 2 },
    { type: 'duelists', count: 1 },
  ]);
});

it('does not pair a player who has left while waiting', () => {
  join().leave();
  const a = join();
  expect(a.all('ready')).toEqual([]);
  const b = join();
  for (const { all } of [a, b]) expect(all('ready')).toHaveLength(1);
});

it('survives malformed messages and actions sent before the match', () => {
  const a = join();
  for (const data of [
    '',
    '{',
    'null',
    '[]',
    '"chat"',
    '{"type":"toString"}',
    '{"type":"action"}',
  ]) {
    a.receive(data);
  }
  a.send({ type: 'action', action: wait });
  a.send(chat({ html: '<b>' }));
  a.send(chat('still here'));
  expect(a.all('chat')).toEqual([chat('still here')]);
});

it('sends chat to everyone but limits the rate', () => {
  const [a, b] = [join(), join()];
  a.send(chat('<b>first</b>'));
  a.send(chat('too soon'));
  b.send(chat('second'));
  vi.advanceTimersByTime(500);
  a.send(chat('third'));
  for (const { all } of [a, b]) {
    expect(all('chat')).toEqual([chat('<b>first</b>'), chat('second'), chat('third')]);
  }
});

it('removes players who do not answer pings', () => {
  const [gone, b] = [join(), join()];
  vi.advanceTimersByTime(25_000);
  expect(b.all('ping')).toHaveLength(1);
  b.send({ type: 'pong' });
  vi.advanceTimersByTime(25_000);
  expect(gone.close).toHaveBeenCalledOnce();
  expect(b.close).not.toHaveBeenCalled();
  expect(b.all('win')).toHaveLength(1);
});

it('has no timer without players', () => {
  expect(vi.getTimerCount()).toBe(0);
  const a = join();
  expect(vi.getTimerCount()).toBe(1);
  a.leave();
  expect(vi.getTimerCount()).toBe(0);
});

it('limits the connections per network', () => {
  server = new GameServer(new Set(['https://a.example']), log);
  const admit = (address?: string) =>
    server.admit({ url: '/online-duel?ship=red', origin: 'https://a.example', address });
  const players = Array.from({ length: 10 }, (_, i) => join('red', `2001:db8::${i}`));
  expect(admit('2001:db8::ffff')).toBe(429);
  expect(admit('2001:db8:1::1')).toBe('red');
  expect(admit()).toBe('red');
  players[0]?.leave();
  expect(admit('2001:db8::ffff')).toBe('red');
});

it('expels a player who sends too many messages, even invalid ones', () => {
  const [a, b] = [join(), join()];
  for (let i = 0; i < 300; i += 1) a.receive('');
  expect(a.close).not.toHaveBeenCalled();
  for (let i = 0; i < 10; i += 1) a.receive('');
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.all('win')).toHaveLength(1);
});

it('expels a player who repairs the ship', () => {
  const [a, b] = [join('navy'), join('navy')];
  const repaired = { ...wait, state: { ...wait.state, hitPoint: 51 } };
  for (const action of [wait, repaired]) a.send({ type: 'action', action });
  expect(b.all('action')).toEqual([{ type: 'action', action: wait }]);
  expect(a.close).toHaveBeenCalledOnce();
  expect(b.all('win')).toHaveLength(1);
});

it('disconnects players who do nothing for ten minutes', () => {
  const [idle, active] = [join('navy'), join('navy')];
  for (let elapsed = 0; elapsed < 10 * 60_000; elapsed += 25_000) {
    idle.send({ type: 'pong' });
    active.send({ type: 'action', action: wait });
    expect(idle.close).not.toHaveBeenCalled();
    vi.advanceTimersByTime(25_000);
  }
  expect(idle.all('idle')).toHaveLength(1);
  expect(idle.close).toHaveBeenCalledOnce();
  expect(active.close).not.toHaveBeenCalled();
  expect(active.all('win')).toHaveLength(1);
});

it('gives a player who waited long the full time for the duel', () => {
  const a = join('navy');
  const stay = (times: number) => {
    for (let i = 0; i < times; i += 1) {
      a.send({ type: 'pong' });
      vi.advanceTimersByTime(25_000);
    }
  };
  stay(20);
  join('navy');
  stay(10);
  expect(a.close).not.toHaveBeenCalled();
});

it('keeps the place of an expelled connection until it is gone', () => {
  const [a, b] = [join(), join()];
  join();
  a.expel('too_large', 1009);
  a.expel('too_large', 1009);
  expect(a.close).toHaveBeenCalledExactlyOnceWith(1009);
  expect(b.all('win')).toHaveLength(1);
  expect(b.all('duelists').at(-1)).toEqual({ type: 'duelists', count: 2 });
  a.send(chat('ignored'));
  expect(b.all('chat')).toEqual([]);
  const request = { url: '/online-duel?ship=red', origin: 'https://a.example' };
  expect(server.admit(request)).toBe(503);
  a.leave();
  a.leave();
  expect(server.admit(request)).toBe('red');
  expect(b.all('win')).toHaveLength(1);
});

it('counts expelled connections towards the limit per network', () => {
  server = new GameServer(new Set(['https://a.example']), log);
  const request = {
    url: '/online-duel?ship=red',
    origin: 'https://a.example',
    address: '192.0.2.1',
  };
  const players = Array.from({ length: 10 }, () => join('red', request.address));
  for (const { expel } of players) expel('flood');
  expect(server.admit(request)).toBe(429);
  expect(vi.getTimerCount()).toBe(0);
  players[0]?.leave();
  expect(server.admit(request)).toBe('red');
});

it('logs a duel from start to end', () => {
  const [a, b] = [join('navy', '192.0.2.1'), join('white', '192.0.2.2')];
  a.send({ type: 'action', action: wait });
  vi.advanceTimersByTime(20_000);
  a.leave();
  a.leave();
  b.leave();
  const loser = { player: '1', address: '192.0.2.1', ship: 'navy' };
  const winner = { player: '2', address: '192.0.2.2', ship: 'white' };
  const duel = expect.any(String);
  expect(logged).toEqual([
    { event: 'join', ...loser },
    { event: 'join', ...winner },
    { event: 'duel_start', duel, players: [loser, winner] },
    { event: 'leave', ...loser },
    { event: 'duel_end', duel, winner, loser, reason: 'left', loserHitPoint: 50, seconds: 20 },
    { event: 'leave', ...winner },
  ]);
  const ids = logged.flatMap((event) => ('duel' in event ? [event.duel] : []));
  expect(new Set(ids).size).toBe(1);
});

it('logs why a player is expelled', () => {
  const [a] = [join('navy', '192.0.2.1'), join()];
  for (let i = 0; i < 310; i += 1) a.receive('');
  expect(logged.slice(3)).toMatchObject([
    { event: 'expel', player: '1', address: '192.0.2.1', reason: 'flood' },
    { event: 'duel_end', loser: { player: '1' }, reason: 'flood' },
  ]);
});

it('logs refused connections', () => {
  server.admit({ url: '/online-duel?ship=red', address: '192.0.2.1' });
  expect(logged).toEqual([{ event: 'refuse', status: 403, address: '192.0.2.1' }]);
});

it('never logs chat', () => {
  join().send(chat('secret'));
  expect(JSON.stringify(logged)).not.toContain('secret');
});
