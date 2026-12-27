import { Barrier } from '../game/barrier.ts';
import { COMMANDS, type Command } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { CircleFunnel } from '../game/funnel.ts';
import { RedShip, SHIP_WIDTH, Ship, type ShipColor, WhiteShip } from '../game/ship.ts';
import type { FunnelState, Match, ShipAction, ShipState } from '../game/sync.ts';

/** There is no message for a loss: the loser simply disconnects. */
export interface ServerToClientEvents {
  duelists: (count: number) => void;
  ready: (match: Match) => void;
  action: (action: ShipAction) => void;
  win: () => void;
  chat: (text: string) => void;
}

/** The payloads are unknown because a client can send anything. */
export interface ClientToServerEvents {
  action: (action: unknown) => void;
  chat: (text: unknown) => void;
}

/** Longer than the fire interval of any ship. */
const MAX_RELOAD = 60;

export const MAX_CHAT_LENGTH = 100;

export function parseChat(data: unknown): string | null {
  if (typeof data !== 'string') return null;
  return data.trim().slice(0, MAX_CHAT_LENGTH) || null;
}

type Fields = Readonly<Record<string, unknown>>;

const isObject = (data: unknown): data is Fields => typeof data === 'object' && data !== null;

/** Also false for NaN. */
const isBetween = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && value >= min && value <= max;

const isCommand = (value: unknown): value is Command =>
  (COMMANDS as readonly unknown[]).includes(value);

function parseFunnel(data: unknown): FunnelState | null {
  if (!isObject(data)) return null;
  const { top, left, centerLeft, theta } = data;
  const reach = CircleFunnel.RADIUS;
  if (
    !isBetween(top, 0, FIELD_HEIGHT) ||
    !isBetween(left, -reach, FIELD_WIDTH + reach) ||
    !isBetween(centerLeft, 0, FIELD_WIDTH) ||
    !isBetween(theta, 0, 360)
  ) {
    return null;
  }
  return { top, left, centerLeft, theta };
}

function parseRed(data: unknown): NonNullable<ShipState['red']> | null {
  if (!isObject(data) || !isObject(data.barrier) || !Array.isArray(data.funnels)) return null;
  const { dodgeCooldown } = data;
  const { isActive, height, cooldown } = data.barrier;
  if (
    typeof isActive !== 'boolean' ||
    !isBetween(height, 0, Barrier.FULL_HEIGHT) ||
    !isBetween(cooldown, 0, Barrier.COOLDOWN) ||
    !isBetween(dodgeCooldown, 0, RedShip.DODGE_INTERVAL) ||
    data.funnels.length > RedShip.MAX_FUNNELS
  ) {
    return null;
  }
  const funnels = data.funnels.map(parseFunnel).filter((funnel) => funnel !== null);
  if (funnels.length !== data.funnels.length) return null;
  return { barrier: { isActive, height, cooldown }, funnels, dodgeCooldown };
}

/** Returns null unless the action is complete and valid for a ship of the given color. */
export function parseAction(data: unknown, color: ShipColor): ShipAction | null {
  if (!isObject(data) || !isObject(data.state)) return null;
  const { command, state } = data;
  const { hitPoint, left, reload } = state;
  if (
    !isCommand(command) ||
    !isBetween(hitPoint, 1, Ship.MAX_HIT_POINT) ||
    !isBetween(left, 0, FIELD_WIDTH - SHIP_WIDTH) ||
    !isBetween(reload, 0, MAX_RELOAD)
  ) {
    return null;
  }
  switch (color) {
    case 'white': {
      const cooldown = isObject(state.white) ? state.white.megaCannonCooldown : null;
      if (!isBetween(cooldown, 0, WhiteShip.MEGA_CANNON_COOLDOWN)) return null;
      return { command, state: { hitPoint, left, reload, white: { megaCannonCooldown: cooldown } } };
    }
    case 'red': {
      const red = parseRed(state.red);
      return red && { command, state: { hitPoint, left, reload, red } };
    }
    case 'olive':
      // Not available online yet, because its funnels and barrier are not synchronized.
      return null;
    case 'navy':
      return { command, state: { hitPoint, left, reload } };
  }
}
