import { type Command, isStep } from './command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { CircleFunnel } from './funnel.ts';
import { RedShip, SHIP_HEIGHT, SHIP_WIDTH, type Ship, type ShipColor, WhiteShip } from './ship.ts';

const FUNNEL_SIZE = 30;

export interface FunnelState {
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
  white?: { megaCannonCooldown: number };
  red?: {
    barrier: { isActive: boolean; height: number; isBroken: boolean };
    funnels: FunnelState[];
    dodgeCooldown: number;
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
    return { hitPoint, left, reload, white: { megaCannonCooldown: ship.megaCannonCooldown } };
  }
  if (ship instanceof RedShip) {
    const { isActive, height, isBroken } = ship.barrier;
    const funnels = ship.funnels.map(({ top, left, centerLeft, theta }) => ({
      top,
      left,
      centerLeft,
      theta,
    }));
    const { dodgeCooldown } = ship;
    const red = { barrier: { isActive, height, isBroken }, funnels, dodgeCooldown };
    return { hitPoint, left, reload, red };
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
    enemy.megaCannonCooldown = state.white.megaCannonCooldown;
  } else if (enemy instanceof RedShip && state.red) {
    enemy.dodgeCooldown = state.red.dodgeCooldown;
    Object.assign(enemy.barrier, state.red.barrier);
    enemy.funnels = state.red.funnels.map((funnel, index) =>
      Object.assign(
        // Reused, because the view keeps one element per funnel.
        enemy.funnels[index] ?? new CircleFunnel(SHIP_HEIGHT, 0, true),
        {
          top: FIELD_HEIGHT - FUNNEL_SIZE - funnel.top,
          left: FIELD_WIDTH - FUNNEL_SIZE - funnel.left,
          centerLeft: FIELD_WIDTH - FUNNEL_SIZE - funnel.centerLeft,
          theta: (funnel.theta + 180) % 360,
        },
      ),
    );
  }
}
