import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { Replay } from '../game/replay.ts';
import type { ShipColor } from '../game/ship.ts';
import { BotPlayer } from './bot.ts';
import { ClaudeCodePlayer } from './claude-code.ts';
import { ClaudePlayer } from './claude.ts';
import { playMatch } from './match.ts';
import type { Player, Seat } from './player.ts';

const TICK_MSEC = 16;
const TICKS_PER_TURN = 12;
const COLORS: readonly ShipColor[] = ['white', 'red', 'navy'];
const USAGE = `Usage: npm run arena -- <player> <player> [--colors white,red] [--seconds 60] [--claude-code]

  player     A Claude model ID such as claude-haiku-5-5, or "bot", which needs no API
  --colors   Ships of both players: white, red or navy (default: white,red)
  --seconds  Length of the match in game time (default: 60)
  --claude-code  Ask the models through "claude -p" and its login instead of the API`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(1);
}

function readArgs() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        colors: { type: 'string', default: 'white,red' },
        seconds: { type: 'string', default: '60' },
        'claude-code': { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
}

const { values, positionals } = readArgs();
const [shipName, enemyName] = positionals;
if (!shipName || !enemyName || positionals.length > 2) fail('Two players are needed.');
const seconds = Number(values.seconds);
if (!(seconds > 0 && seconds <= 600)) fail('--seconds must be between 1 and 600.');
const [shipColor, enemyColor] = values.colors
  .split(',')
  .map((name) => COLORS.find((color) => color === name) ?? fail(`Unknown ship: ${name}`));
if (!shipColor || !enemyColor) fail('--colors needs two ships.');

function createPlayer(name: string, seat: Seat): Player {
  if (name === 'bot') return new BotPlayer(seat);
  return values['claude-code'] ? new ClaudeCodePlayer(name, seat) : new ClaudePlayer(name, seat);
}

const ticksPerTurn = TICKS_PER_TURN;
const players = {
  ship: createPlayer(shipName, { color: shipColor, enemyColor, ticksPerTurn }),
  enemy: createPlayer(enemyName, { color: enemyColor, enemyColor: shipColor, ticksPerTurn }),
};
const replay: Replay = {
  ticksPerTurn,
  ship: { name: shipName, color: shipColor },
  enemy: { name: enemyName, color: enemyColor },
  turns: [],
};
const labels = { ship: `${shipName} (${shipColor})`, enemy: `${enemyName} (${enemyColor})` };
const maxTurns = Math.ceil((seconds * 1000) / TICK_MSEC / ticksPerTurn);

/** Also called when a match is cut short, so that the turns already paid for are not lost. */
function save(): void {
  if (replay.turns.length === 0) return;
  const directory = new URL('../../replays/', import.meta.url);
  mkdirSync(directory, { recursive: true });
  const name = new Date().toISOString().slice(0, 19).replaceAll(':', '-');
  const file = new URL(`${name}.json`, directory);
  writeFileSync(file, JSON.stringify(replay));
  console.log(`\nSaved ${fileURLToPath(file)}`);
  console.log('To watch it: npm run dev, then open http://localhost:5173/replay.html');
}

process.once('SIGINT', () => {
  save();
  process.exit(130);
});

try {
  const game = await playMatch(replay, players, maxTurns, ({ duel }) => {
    const { ship, enemy } = duel;
    const turn = `${replay.turns.length}/${maxTurns}`;
    console.log(`${turn}  ${labels.ship} ${ship.hitPoint} - ${enemy.hitPoint} ${labels.enemy}`);
  });
  const result = game.judge();
  console.log(
    result === 'draw' ? '\nDraw' : `\nWinner: ${result === 'win' ? labels.ship : labels.enemy}`,
  );
} catch (error) {
  console.error(`\nStopped: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  for (const side of ['ship', 'enemy'] as const) {
    const times = replay.turns.map((turn) => turn[side].msec).sort((a, b) => a - b);
    const median = times[Math.floor(times.length / 2)] ?? 0;
    console.log(`${labels[side]}: median ${median}ms, ${players[side].report()}`);
  }
  save();
}
