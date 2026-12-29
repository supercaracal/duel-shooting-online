import { Barrier, DoubleBarrier } from '../game/barrier.ts';
import { COMMANDS, type Command } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { CircleFunnel } from '../game/funnel.ts';
import {
  LIVING_FUNNEL_PHASES,
  LivingFunnel,
  type LivingFunnelState,
} from '../game/living-funnel.ts';
import {
  COLORS,
  OliveShip,
  RedShip,
  SHIP_WIDTH,
  Ship,
  type ShipColor,
  WhiteShip,
} from '../game/ship.ts';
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

/** Sent when the client connects, and again whenever it reconnects. */
export interface Entry {
  ship: ShipColor;
}

/** Longer than the fire interval of any ship. */
const MAX_RELOAD = 60;

/** How far a living funnel can stick out of the field next to a ship at the edge. */
const LIVING_FUNNEL_MARGIN = 100;
/** Faster than a living funnel ever gets. */
const LIVING_FUNNEL_MAX_SPEED = 50;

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

/** A whole number from 0 to the maximum. */
const isCount = (value: unknown, max: number): value is number =>
  isBetween(value, 0, max) && Number.isInteger(value);

/** Returns the ship the player wants, or null if there is no such ship. */
export function parseEntry(data: unknown): Entry | null {
  const ship = isObject(data) ? COLORS.find((color) => color === data.ship) : undefined;
  return ship ? { ship } : null;
}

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
  const { dodgeCooldown, funnelAmmo, funnelCooldown } = data;
  const { isActive, height, isBroken } = data.barrier;
  if (
    typeof isActive !== 'boolean' ||
    typeof isBroken !== 'boolean' ||
    !isBetween(height, 0, Barrier.FULL_HEIGHT) ||
    !isBetween(dodgeCooldown, 0, RedShip.DODGE_INTERVAL) ||
    !isCount(funnelAmmo, RedShip.MAX_FUNNEL_AMMO) ||
    !isCount(funnelCooldown, RedShip.FUNNEL_COOLDOWN) ||
    data.funnels.length > RedShip.MAX_FUNNELS
  ) {
    return null;
  }
  const funnels = data.funnels.map(parseFunnel).filter((funnel) => funnel !== null);
  if (funnels.length !== data.funnels.length) return null;
  return {
    barrier: { isActive, height, isBroken },
    funnels,
    dodgeCooldown,
    funnelAmmo,
    funnelCooldown,
  };
}

const isPhase = (value: unknown): value is LivingFunnelState['phase'] =>
  (LIVING_FUNNEL_PHASES as readonly unknown[]).includes(value);

function parseLivingFunnel(data: unknown): LivingFunnelState | null {
  if (!isObject(data)) return null;
  const { phase, top, left, angle, speedX, speedY } = data;
  const { ammo, age, launchDelay, shotDelay, hasArrived, isOnStation } = data;
  const margin = LIVING_FUNNEL_MARGIN;
  const maxSpeed = LIVING_FUNNEL_MAX_SPEED;
  if (
    !isPhase(phase) ||
    !isBetween(top, -margin, FIELD_HEIGHT + margin) ||
    !isBetween(left, -margin, FIELD_WIDTH + margin) ||
    !isBetween(angle, -Math.PI, Math.PI) ||
    !isBetween(speedX, -maxSpeed, maxSpeed) ||
    !isBetween(speedY, -maxSpeed, maxSpeed) ||
    !isCount(ammo, LivingFunnel.MAX_AMMO) ||
    !isCount(age, Number.MAX_SAFE_INTEGER) ||
    !isCount(launchDelay, LivingFunnel.MAX_LAUNCH_DELAY) ||
    !(shotDelay === null || isCount(shotDelay, LivingFunnel.MAX_SHOT_DELAY)) ||
    typeof hasArrived !== 'boolean' ||
    typeof isOnStation !== 'boolean'
  ) {
    return null;
  }
  return {
    phase,
    top,
    left,
    angle,
    speedX,
    speedY,
    ammo,
    age,
    launchDelay,
    shotDelay,
    hasArrived,
    isOnStation,
  };
}

function parseOlive(data: unknown): NonNullable<ShipState['olive']> | null {
  if (!isObject(data) || !isObject(data.barrier) || !Array.isArray(data.funnels)) return null;
  const { isGuarding, burstCooldown, burstRows, burstWait } = data;
  const { isActive, strength, isBroken } = data.barrier;
  if (
    typeof isActive !== 'boolean' ||
    typeof isBroken !== 'boolean' ||
    typeof isGuarding !== 'boolean' ||
    !isBetween(strength, 0, DoubleBarrier.FULL_STRENGTH) ||
    !isCount(burstCooldown, OliveShip.BURST_COOLDOWN) ||
    !isCount(burstRows, OliveShip.BURST_ROWS) ||
    !isCount(burstWait, OliveShip.BURST_INTERVAL - 1) ||
    data.funnels.length !== LivingFunnel.COUNT
  ) {
    return null;
  }
  const funnels = data.funnels.map(parseLivingFunnel).filter((funnel) => funnel !== null);
  if (funnels.length !== data.funnels.length) return null;
  return {
    barrier: { isActive, strength, isBroken },
    funnels,
    isGuarding,
    burstCooldown,
    burstRows,
    burstWait,
  };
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
    case 'olive': {
      const olive = parseOlive(state.olive);
      return olive && { command, state: { hitPoint, left, reload, olive } };
    }
    case 'navy':
      return { command, state: { hitPoint, left, reload } };
  }
}
