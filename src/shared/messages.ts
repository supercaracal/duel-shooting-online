import { Barrier, DoubleBarrier } from '../game/barrier.ts';
import { COMMANDS, type Command } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { CircleDrone } from '../game/drone.ts';
import { LIVING_DRONE_PHASES, LivingDrone, type LivingDroneState } from '../game/living-drone.ts';
import {
  COLORS,
  MUZZLE_SIZE,
  OliveShip,
  RedShip,
  SHIP_HEIGHT,
  SHIP_WIDTH,
  Ship,
  type ShipColor,
  WhiteShip,
} from '../game/ship.ts';
import type { DroneState, Match, ShipAction, ShipState } from '../game/sync.ts';

/** There is no message for a loss: the loser simply disconnects. */
export type ServerMessage =
  | { type: 'duelists'; count: number }
  | { type: 'ready'; match: Match }
  | { type: 'action'; action: ShipAction }
  | { type: 'win' }
  | { type: 'chat'; text: string }
  /** To be answered with a pong, which shows that the player is still there. */
  | { type: 'ping' }
  /** The player did nothing for too long and is about to be disconnected. */
  | { type: 'idle' };

export type ClientMessage =
  { type: 'action'; action: ShipAction } | { type: 'chat'; text: string } | { type: 'pong' };

/** The contents are unknown because a client can send anything. */
type UncheckedClientMessage =
  { type: 'action'; action: unknown } | { type: 'chat'; text: unknown } | { type: 'pong' };

/** Longer than the fire interval of any ship. */
const MAX_RELOAD = 60;

/** The lowest a circle drone gets: where the ship at the bottom releases it. */
const DRONE_MAX_TOP = FIELD_HEIGHT - SHIP_HEIGHT - MUZZLE_SIZE;
const DRONE_MIN_TOP = DRONE_MAX_TOP - CircleDrone.RADIUS * 2;
/** For rounding errors of floating point numbers. */
const EPSILON = 1e-6;

/** How far a living drone can stick out of the field next to a ship at the edge. */
const LIVING_DRONE_MARGIN = 150;
/** A living drone stays around the middle of the field or below, and never gets this far up. */
const LIVING_DRONE_MIN_TOP = FIELD_HEIGHT / 4;
/** Faster than a living drone ever gets. */
const LIVING_DRONE_MAX_SPEED = 50;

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

/** Returns null if there is no such ship. */
export function parseShip(data: unknown): ShipColor | null {
  return COLORS.find((color) => color === data) ?? null;
}

/** Returns null for anything but a known type of message. Does not check the contents. */
export function parseClientMessage(json: string): UncheckedClientMessage | null {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isObject(data)) return null;
  switch (data.type) {
    case 'action':
      return { type: 'action', action: data.action };
    case 'chat':
      return { type: 'chat', text: data.text };
    case 'pong':
      return { type: 'pong' };
    default:
      return null;
  }
}

const isCommand = (value: unknown): value is Command =>
  (COMMANDS as readonly unknown[]).includes(value);

function parseDrone(data: unknown): DroneState | null {
  if (!isObject(data)) return null;
  const { top, left, centerLeft, theta } = data;
  // Anywhere else, it would shoot from where it cannot be.
  const reach = CircleDrone.RADIUS + EPSILON;
  if (
    !isBetween(top, DRONE_MIN_TOP - EPSILON, DRONE_MAX_TOP + EPSILON) ||
    !isBetween(centerLeft, 0, FIELD_WIDTH) ||
    !isBetween(left, centerLeft - reach, centerLeft + reach) ||
    !isBetween(theta, 0, 360)
  ) {
    return null;
  }
  return { top, left, centerLeft, theta };
}

function parseRed(data: unknown): NonNullable<ShipState['red']> | null {
  if (!isObject(data) || !isObject(data.barrier) || !Array.isArray(data.drones)) return null;
  const { dodgeCooldown, droneAmmo, droneCooldown } = data;
  const { isActive, height, isBroken } = data.barrier;
  if (
    typeof isActive !== 'boolean' ||
    typeof isBroken !== 'boolean' ||
    !isBetween(height, 0, Barrier.FULL_HEIGHT) ||
    !isBetween(dodgeCooldown, 0, RedShip.DODGE_INTERVAL) ||
    !isCount(droneAmmo, RedShip.MAX_DRONE_AMMO) ||
    !isCount(droneCooldown, RedShip.DRONE_COOLDOWN) ||
    data.drones.length > RedShip.MAX_DRONES
  ) {
    return null;
  }
  const drones = data.drones.map(parseDrone).filter((drone) => drone !== null);
  if (drones.length !== data.drones.length) return null;
  return {
    barrier: { isActive, height, isBroken },
    drones,
    dodgeCooldown,
    droneAmmo,
    droneCooldown,
  };
}

const isPhase = (value: unknown): value is LivingDroneState['phase'] =>
  (LIVING_DRONE_PHASES as readonly unknown[]).includes(value);

function parseLivingDrone(data: unknown): LivingDroneState | null {
  if (!isObject(data)) return null;
  const { phase, top, left, angle, speedX, speedY } = data;
  const { ammo, age, launchDelay, shotDelay, hasArrived, isOnStation } = data;
  const margin = LIVING_DRONE_MARGIN;
  const maxSpeed = LIVING_DRONE_MAX_SPEED;
  // A drone that has never left the ship is still where it was created.
  const isUnused = phase === 'stored' && top === 0 && left === 0;
  if (
    !isPhase(phase) ||
    !(isUnused || isBetween(top, LIVING_DRONE_MIN_TOP, FIELD_HEIGHT + margin)) ||
    // A stored drone never takes a place around the ship, where it would shoot in a burst.
    (phase === 'stored' && isOnStation !== false) ||
    !isBetween(left, -margin, FIELD_WIDTH + margin) ||
    !isBetween(angle, -Math.PI, Math.PI) ||
    !isBetween(speedX, -maxSpeed, maxSpeed) ||
    !isBetween(speedY, -maxSpeed, maxSpeed) ||
    !isCount(ammo, LivingDrone.MAX_AMMO) ||
    !isCount(age, Number.MAX_SAFE_INTEGER) ||
    !isCount(launchDelay, LivingDrone.MAX_LAUNCH_DELAY) ||
    !(shotDelay === null || (isCount(shotDelay, LivingDrone.MAX_SHOT_DELAY) && shotDelay > 0)) ||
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
  if (!isObject(data) || !isObject(data.barrier) || !Array.isArray(data.drones)) return null;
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
    data.drones.length !== LivingDrone.COUNT
  ) {
    return null;
  }
  const drones = data.drones.map(parseLivingDrone).filter((drone) => drone !== null);
  if (drones.length !== data.drones.length) return null;
  return {
    barrier: { isActive, strength, isBroken },
    drones,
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
      const cooldown = isObject(state.white) ? state.white.heavyCannonCooldown : null;
      if (!isBetween(cooldown, 0, WhiteShip.HEAVY_CANNON_COOLDOWN)) return null;
      return {
        command,
        state: { hitPoint, left, reload, white: { heavyCannonCooldown: cooldown } },
      };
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
