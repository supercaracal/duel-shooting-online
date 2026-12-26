import Anthropic from '@anthropic-ai/sdk';
import type { ShipColor } from '../game/ship.ts';
import { ACTIONS, type Observation } from './observation.ts';
import type { Decision, Player, Seat } from './player.ts';

const MAX_REASON_LENGTH = 120;

const WEAPONS: Record<ShipColor, string> = {
  white: `- attack: one straight bullet, 10px per tick. Reload 8 ticks.
- funnel: a drone that flies until it is above the enemy, fires one straight bullet and returns. At most 5 at once. Reload 8 ticks.
- megaCannon: about 10 volleys of 3 straight bullets over 29 ticks from wherever the ship is, so stay aligned with the enemy. Cooldown 250 ticks.`,
  red: `- attack: one homing bullet. It follows the target at 5px per tick until the middle of the field, then flies straight at 15px per tick. Reload 12 ticks. Not possible while the barrier is active.
- funnel: the first two uses each leave a drone circling where the ship is. After that, every use fires one homing bullet from each drone, even while the barrier is active. Reload 12 ticks.
- barrier: absorbs 10 bullets. Cooldown 250 ticks once broken.
- avoid: jumps 90px at once to the safer side.`,
  navy: `- attack: three curving bullets that land at the enemy's position and 90px to both sides of it. They take 40 ticks and speed up on the way. Reload 8 ticks.
- attack1 to attack8: one such bullet to a fixed place. attack1 lands at x=45, attack2 at x=135, and so on every 90px up to attack8 at x=675. Reload 8 ticks.`,
};

export function buildSystemPrompt({ color, enemyColor, ticksPerTurn }: Seat): string {
  return `You are the pilot in a one-on-one shooting game. Bring the enemy from 100 hit points to 0 before it does that to you. Every bullet that hits takes 1 point. If time runs out, the ship with more points wins.

The field is 720px wide. You are at the bottom and the enemy is at the top, about 400px away. Ships only move sideways. x is the center of an object, 0 is your left edge, and your x stays between 45 and 675.

The game is paused while you think. Each answer controls your ship for the next ${ticksPerTurn} ticks, and the enemy decides at the same time without seeing your answer:
- move: whole number from -${ticksPerTurn} to ${ticksPerTurn}. The ship moves 10px per tick for that many ticks. Negative is left, positive is right.
- action: starts after the move and repeats until the turn ends, as reload allows. The ship cannot move and act at the same time, so a full-length move leaves no time to act.
- reason: your thinking in one short sentence for the audience.

A bullet hits when its x is within about 60px of your x as it reaches you. landingX is where a bullet will arrive, or null while it can still follow you. movedBy is how far the enemy moved in the last turn.

Your actions:
${WEAPONS[color]}
- wait: does nothing.

The enemy's weapons:
${WEAPONS[enemyColor]}`;
}

export function buildSchema({ color }: Seat): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      reason: { type: 'string' },
      move: { type: 'integer' },
      action: { type: 'string', enum: [...ACTIONS[color]] },
    },
    required: ['reason', 'move', 'action'],
    additionalProperties: false,
  };
}

/** Returns null unless the answer is one that the ship can carry out. */
export function parseDecision(text: string, { color, ticksPerTurn }: Seat): Decision | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const { move, action, reason } = data as Record<string, unknown>;
  const known = ACTIONS[color].find((candidate) => candidate === action);
  if (typeof move !== 'number' || !Number.isInteger(move) || !known) return null;
  return {
    move: Math.max(-ticksPerTurn, Math.min(ticksPerTurn, move)),
    action: known,
    reason: typeof reason === 'string' ? reason.slice(0, MAX_REASON_LENGTH) : '',
  };
}

/** Each turn is an independent request, so the cost of a turn does not grow during the match. */
export class ClaudePlayer implements Player {
  readonly name: string;
  readonly #client: Anthropic;
  readonly #seat: Seat;
  readonly #request: Omit<Anthropic.MessageCreateParamsNonStreaming, 'messages'>;
  readonly #usage = { input: 0, output: 0, passes: 0 };

  constructor(model: string, seat: Seat, client = new Anthropic({ maxRetries: 5 })) {
    this.name = model;
    this.#client = client;
    this.#seat = seat;
    // No refusal fallback on purpose: another model must not play in place of this one.
    this.#request = {
      model,
      max_tokens: 4000,
      system: buildSystemPrompt(seat),
      output_config: {
        effort: 'low',
        format: {
          type: 'json_schema',
          schema: buildSchema(seat),
        },
      },
    };
  }

  async decide(observation: Observation): Promise<Decision | null> {
    const response = await this.#client.messages.create({
      ...this.#request,
      messages: [{ role: 'user', content: JSON.stringify(observation) }],
    });
    this.#usage.input += response.usage.input_tokens;
    this.#usage.output += response.usage.output_tokens;
    const text = response.content.find((block) => block.type === 'text')?.text ?? '';
    const decision =
      response.stop_reason === 'end_turn' ? parseDecision(text, this.#seat) : null;
    if (!decision) this.#usage.passes += 1;
    return decision;
  }

  report(): string {
    const { input, output, passes } = this.#usage;
    return `${input} input tokens, ${output} output tokens, ${passes} unusable answers`;
  }
}
