import type { Command } from '../game/command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { RedShip, SHIP_HEIGHT, SHIP_WIDTH, type Ship, type ShipColor, WhiteShip } from '../game/ship.ts';

/** What a player can order besides moving. Same as what the keyboard offers. */
export const ACTIONS: Record<ShipColor, readonly Command[]> = {
  white: ['attack', 'funnel', 'megaCannon', 'wait'],
  red: ['attack', 'funnel', 'barrier', 'avoid', 'wait'],
  navy: [
    'attack',
    'attack1',
    'attack2',
    'attack3',
    'attack4',
    'attack5',
    'attack6',
    'attack7',
    'attack8',
    'wait',
  ],
};

/** The duel seen by one pilot. Every x is the center of the object, from the pilot's left. */
export interface Observation {
  you: { hitPoint: number; x: number } & Record<string, unknown>;
  enemy: { hitPoint: number; x: number; movedBy: number } & Record<string, unknown>;
  /** Closest first. */
  incomingBullets: { x: number; distance: number; landingX: number | null }[];
}

const BULLET_SIZE = 30;
const BULLET_HALF = BULLET_SIZE / 2;

/** Both pilots see their own ship at the bottom, so the upper one sees the field rotated. */
const viewX = (x: number, viewer: Ship): number =>
  Math.round(viewer.isEnemy ? FIELD_WIDTH - x : x);

/** Vertical distance that is left until a bullet is level with the viewer's ship. */
const distanceTo = (viewer: Ship, bulletTop: number): number =>
  Math.max(
    0,
    Math.round(
      viewer.isEnemy ? bulletTop - BULLET_SIZE : FIELD_HEIGHT - SHIP_HEIGHT - bulletTop,
    ),
  );

function describeWeapons(ship: Ship, viewer: Ship): Record<string, unknown> {
  if (ship instanceof WhiteShip) {
    return {
      megaCannonCooldownTicks: ship.megaCannonCooldown,
      funnelsOut: ship.funnels.map(({ left }) => viewX(left + BULLET_HALF, viewer)),
    };
  }
  if (ship instanceof RedShip) {
    const { isActive, height, cooldown } = ship.barrier;
    return {
      barrier: { isActive, hitsLeft: isActive ? height / 2 : 0, cooldownTicks: cooldown },
      funnelsOut: ship.funnels.map(({ left }) => viewX(left + BULLET_HALF, viewer)),
    };
  }
  return {};
}

export function observe(ship: Ship, enemy: Ship, lastEnemyLeft: number): Observation {
  const centerOf = (left: number): number => viewX(left + SHIP_WIDTH / 2, ship);
  return {
    you: {
      hitPoint: ship.hitPoint,
      x: centerOf(ship.left),
      reloadTicks: ship.reload,
      ...describeWeapons(ship, ship),
    },
    enemy: {
      hitPoint: enemy.hitPoint,
      x: centerOf(enemy.left),
      movedBy: centerOf(enemy.left) - centerOf(lastEnemyLeft),
      ...describeWeapons(enemy, ship),
    },
    incomingBullets: enemy.bullets
      .map(({ top, left, landingLeft }) => ({
        x: viewX(left + BULLET_HALF, ship),
        distance: distanceTo(ship, top),
        landingX: landingLeft === null ? null : viewX(landingLeft + BULLET_HALF, ship),
      }))
      .sort((a, b) => a.distance - b.distance),
  };
}
