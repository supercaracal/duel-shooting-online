import { type Command, isStep } from './command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { CircleDrone } from './drone.ts';
import type { LivingDroneState } from './living-drone.ts';
import {
  OliveShip,
  RedShip,
  SHIP_HEIGHT,
  SHIP_WIDTH,
  type Ship,
  type ShipColor,
  WhiteShip,
} from './ship.ts';

const DRONE_SIZE = 30;

export interface DroneState {
  top: number;
  left: number;
  centerLeft: number;
  theta: number;
}

/** What the opponent cannot reliably work out, in the coordinates of the ship's pilot. */
export interface ShipState {
  hitPoint: number;
  left: number;
  /** Sent because commands can arrive closer together than they were given. */
  reload: number;
  white?: { heavyCannonCooldown: number };
  red?: {
    barrier: { isActive: boolean; height: number; isBroken: boolean };
    drones: DroneState[];
    dodgeCooldown: number;
    droneAmmo: number;
    droneCooldown: number;
  };
  olive?: {
    barrier: { isActive: boolean; strength: number; isBroken: boolean };
    drones: LivingDroneState[];
    isGuarding: boolean;
    burstCooldown: number;
    burstRows: number;
    burstWait: number;
  };
}

/** A command and the state of the ship right before it. */
export interface ShipAction {
  command: Command;
  state: ShipState;
}

export interface Match {
  ship: ShipColor;
  enemy: ShipColor;
}

export function captureState(ship: Ship): ShipState {
  const { hitPoint, left, reload } = ship;
  if (ship instanceof WhiteShip) {
    return { hitPoint, left, reload, white: { heavyCannonCooldown: ship.heavyCannonCooldown } };
  }
  if (ship instanceof RedShip) {
    const { isActive, height, isBroken } = ship.barrier;
    const drones = ship.drones.map(({ top, left, centerLeft, theta }) => ({
      top,
      left,
      centerLeft,
      theta,
    }));
    const { dodgeCooldown, droneAmmo, droneCooldown } = ship;
    const red = {
      barrier: { isActive, height, isBroken },
      drones,
      dodgeCooldown,
      droneAmmo,
      droneCooldown,
    };
    return { hitPoint, left, reload, red };
  }
  if (ship instanceof OliveShip) {
    const { isActive, strength, isBroken } = ship.barrier;
    const { isGuarding, burstCooldown, burstRows, burstWait } = ship;
    const olive = {
      barrier: { isActive, strength, isBroken },
      drones: ship.drones.map((drone) => drone.capture()),
      isGuarding,
      burstCooldown,
      burstRows,
      burstWait,
    };
    return { hitPoint, left, reload, olive };
  }
  return { hitPoint, left, reload };
}

/**
 * Corrects the enemy ship before it executes the command.
 * Both pilots see their own ship at the bottom, so everything is rotated by 180 degrees.
 */
export function applyState(enemy: Ship, { command, state }: ShipAction): void {
  enemy.hitPoint = state.hitPoint;
  enemy.reload = state.reload;
  // Correcting the position in the middle of a move would make the ship jitter.
  if (!isStep(command)) enemy.left = FIELD_WIDTH - SHIP_WIDTH - state.left;
  if (enemy instanceof WhiteShip && state.white) {
    enemy.heavyCannonCooldown = state.white.heavyCannonCooldown;
  } else if (enemy instanceof RedShip && state.red) {
    const { dodgeCooldown, droneAmmo, droneCooldown } = state.red;
    Object.assign(enemy, { dodgeCooldown, droneAmmo, droneCooldown });
    Object.assign(enemy.barrier, state.red.barrier);
    enemy.drones = state.red.drones.map((drone, index) =>
      Object.assign(
        // Reused, because the view keeps one element per drone.
        enemy.drones[index] ?? new CircleDrone(SHIP_HEIGHT, 0, true),
        {
          top: FIELD_HEIGHT - DRONE_SIZE - drone.top,
          left: FIELD_WIDTH - DRONE_SIZE - drone.left,
          centerLeft: FIELD_WIDTH - DRONE_SIZE - drone.centerLeft,
          theta: (drone.theta + 180) % 360,
        },
      ),
    );
  } else if (enemy instanceof OliveShip && state.olive) {
    const { barrier, drones, isGuarding, burstCooldown, burstRows, burstWait } = state.olive;
    Object.assign(enemy.barrier, barrier);
    Object.assign(enemy, { isGuarding, burstCooldown });
    // The copy may be ahead of the sender, and a forged state must not rewind the burst.
    const isRewound = OliveShip.burstTicksLeft(state.olive) > OliveShip.burstTicksLeft(enemy);
    if (!isRewound) Object.assign(enemy, { burstRows, burstWait });
    const carrier = { left: FIELD_WIDTH - SHIP_WIDTH - state.left };
    for (const [index, drone] of drones.entries()) {
      enemy.drones[index]?.restore(rotateLivingDrone(drone), carrier);
    }
    // Nothing else would call back the drones once the copy has fired its last row.
    if (isRewound && !enemy.isBursting) for (const drone of enemy.drones) drone.recall();
  }
}

function rotateLivingDrone(drone: LivingDroneState): LivingDroneState {
  return {
    ...drone,
    top: FIELD_HEIGHT - DRONE_SIZE - drone.top,
    left: FIELD_WIDTH - DRONE_SIZE - drone.left,
    angle: drone.angle + Math.PI,
    speedX: -drone.speedX,
    speedY: -drone.speedY,
  };
}
