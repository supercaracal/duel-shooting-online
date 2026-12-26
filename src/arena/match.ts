import { type Replay, type Turn, TurnDuel } from '../game/replay.ts';
import { observe } from './observation.ts';
import type { Player } from './player.ts';

async function takeTurn(player: Player, ...args: Parameters<typeof observe>): Promise<Turn> {
  const startedAt = performance.now();
  const decision = await player.decide(observe(...args));
  const msec = Math.round(performance.now() - startedAt);
  return { ...(decision ?? { move: 0, action: 'wait', reason: '(no usable answer)' }), msec };
}

/**
 * Plays until one ship goes down or the turns run out. Turns are added to the replay as they
 * are played, so that the caller still has them if a player fails halfway.
 */
export async function playMatch(
  replay: Replay,
  players: { ship: Player; enemy: Player },
  maxTurns: number,
  onTurn: (game: TurnDuel) => void = () => undefined,
): Promise<TurnDuel> {
  const game = new TurnDuel(replay);
  const { ship, enemy } = game.duel;
  let last = { ship: ship.left, enemy: enemy.left };
  while (!game.duel.outcome && replay.turns.length < maxTurns) {
    const [shipTurn, enemyTurn] = await Promise.all([
      takeTurn(players.ship, ship, enemy, last.enemy),
      takeTurn(players.enemy, enemy, ship, last.ship),
    ]);
    last = { ship: ship.left, enemy: enemy.left };
    const turn = { ship: shipTurn, enemy: enemyTurn };
    replay.turns.push(turn);
    for (let i = 0; i < replay.ticksPerTurn; i += 1) game.tick(turn);
    onTurn(game);
  }
  return game;
}
