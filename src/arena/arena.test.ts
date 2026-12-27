import { describe, expect, it } from 'vitest';
import { type Replay, TurnDuel } from '../game/replay.ts';
import { createShip } from '../game/ship.ts';
import { BotPlayer } from './bot.ts';
import { buildSystemPrompt, parseDecision } from './claude.ts';
import { playMatch } from './match.ts';
import { observe } from './observation.ts';

const ticksPerTurn = 12;

describe('playMatch', () => {
  it('leaves a replay that ends the same way', async () => {
    const replay: Replay = {
      ticksPerTurn,
      ship: { name: 'a', color: 'white' },
      enemy: { name: 'b', color: 'red' },
      turns: [],
    };
    const players = {
      ship: new BotPlayer({ color: 'white', enemyColor: 'red', ticksPerTurn }),
      enemy: new BotPlayer({ color: 'red', enemyColor: 'white', ticksPerTurn }),
    };
    const played = await playMatch(replay, players, 100);

    const loaded = JSON.parse(JSON.stringify(replay)) as Replay;
    const replayed = new TurnDuel(loaded);
    for (const turn of loaded.turns) {
      for (let i = 0; i < ticksPerTurn; i += 1) replayed.tick(turn);
    }
    const summarize = ({ duel: { ship, enemy } }: TurnDuel) =>
      [ship, enemy].map(({ hitPoint, left, bullets }) => [hitPoint, left, bullets.length]);
    expect(summarize(replayed)).toEqual(summarize(played));
    expect(played.duel.ship.hitPoint + played.duel.enemy.hitPoint).toBeLessThan(200);
  });
});

describe('observe', () => {
  it('looks the same from both sides', () => {
    const lower = createShip('white', false);
    const upper = createShip('white', true);
    lower.execute('attack', upper);
    upper.execute('attack', lower);
    expect(observe(upper, lower, lower.left)).toEqual(observe(lower, upper, upper.left));
  });
});

describe('parseDecision', () => {
  const seat = { color: 'white', enemyColor: 'red', ticksPerTurn } as const;

  it('limits the move to the length of a turn', () => {
    const text = JSON.stringify({ move: -99, action: 'attack', reason: 'Run' });
    expect(parseDecision(text, seat)).toEqual({ move: -12, action: 'attack', reason: 'Run' });
  });

  it.each([
    ['broken JSON', '{"move": 1'],
    ['a weapon of another ship', '{"move": 1, "action": "barrier", "reason": ""}'],
    ['a move that is not a whole number', '{"move": 0.5, "action": "attack", "reason": ""}'],
  ])('rejects %s', (_, text) => {
    expect(parseDecision(text, seat)).toBeNull();
  });
});

describe('buildSystemPrompt', () => {
  it('describes the field and the weapons as they are in the game', () => {
    const prompt = buildSystemPrompt({ color: 'navy', enemyColor: 'white', ticksPerTurn });
    expect(prompt).toContain('776px wide');
    expect(prompt).toContain('between 45 and 731');
    expect(prompt).toContain('attack1 lands at x=48.5');
    expect(prompt).toContain('attack8 at x=727.5');
  });
});
