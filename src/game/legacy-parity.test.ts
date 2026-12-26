// Replays the same duels in the legacy game and in the new logic, and compares every tick.
// Delete this file together with the legacy code.
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import legacySource from '../../assets/javascripts/duel-shooting-online.js?raw';
import { createAI } from './ai.ts';
import type { Command, Pilot } from './command.ts';
import { Duel } from './duel.ts';
import type { Random } from './random.ts';
import { RedShip, type Ship, type ShipColor, WhiteShip, createShip } from './ship.ts';

const MAX_TICKS = 1500;

interface LegacySprite {
  currentTop: number;
  currentLeft: number;
  currentTransformRotate: number;
  theta: number;
  isFunnelSlider?: boolean;
  instanceOfBullet?: () => boolean;
}
interface LegacyShip extends LegacySprite {
  hitPoint: number;
  iField?: { isActive: boolean; waitCount: number; elm: HTMLElement };
}
interface LegacyWeapon {
  elms: LegacySprite[];
  funnelCircles: LegacySprite[];
  megaCannonWaitCount: number;
}
interface LegacyGame {
  ships: { ship: LegacyShip; enemy: LegacyShip };
  weapons: { ship: LegacyWeapon; enemy: LegacyWeapon };
  actions: { ship: { nextCommand: Command | null } };
  routine(): void;
}

function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

function startLegacy(mode: 'Demo' | 'Offline', ship: ShipColor, enemy: ShipColor, random: Random) {
  const { window } = new JSDOM('<!DOCTYPE html><body></body>', { runScripts: 'outside-only' });
  // The typo made the enemy's funnels turn the wrong way. It is fixed on purpose.
  window.eval(legacySource.replaceAll('isCloclwise', 'isClockwise'));
  window.eval(`
    HTMLMediaElement.prototype.play = function () {};
    // Only for looks, but it uses random numbers.
    IField.prototype.changeColor = function () {};
    // jsdom has no layout.
    IField.prototype.getHeight = function () { return parseInt(this.elm.style.height, 10); };
    DuelShooting.prototype.getShipColors = function () {
      return { ship: '${ship}', enemy: '${enemy}' };
    };
  `);
  window.Math.random = random;
  const game = window.eval(`new DuelShooting${mode}('')`) as LegacyGame;
  return { game, close: () => window.close() };
}

const position = ({ currentTop: top, currentLeft: left }: LegacySprite) => ({ top, left });

function legacyState(ship: LegacyShip, weapon: LegacyWeapon) {
  return {
    left: ship.currentLeft,
    hitPoint: ship.hitPoint,
    bullets: weapon.elms.filter((elm) => elm.instanceOfBullet).map(position),
    sliders: weapon.elms.filter((elm) => elm.isFunnelSlider).map(position),
    circles: weapon.funnelCircles.map((elm) => ({ ...position(elm), theta: elm.theta })),
    megaCannon: weapon.megaCannonWaitCount,
    barrier: ship.iField && {
      isActive: ship.iField.isActive,
      cooldown: ship.iField.waitCount,
      height: parseInt(ship.iField.elm.style.height, 10),
    },
    defences: ship.iField && weapon.elms.slice(2, 4).map((elm) => elm.currentTransformRotate),
  };
}

function newState(ship: Ship) {
  const red = ship instanceof RedShip ? ship : undefined;
  const white = ship instanceof WhiteShip ? ship : undefined;
  return {
    left: ship.left,
    hitPoint: ship.hitPoint,
    bullets: ship.bullets.map(({ top, left }) => ({ top, left })),
    sliders: white?.funnels.map(({ top, left }) => ({ top, left })) ?? [],
    circles: red?.funnels.map(({ top, left, theta }) => ({ top, left, theta })) ?? [],
    megaCannon: white?.megaCannonCooldown ?? 0,
    barrier: red && {
      isActive: red.barrier.isActive,
      cooldown: red.barrier.cooldown,
      height: red.barrier.height,
    },
    defences: red?.defences.map(({ angle }) => angle),
  };
}

const PLAYER_COMMANDS: Record<ShipColor, readonly Command[]> = {
  white: ['stepLeft', 'stepRight', 'wait', 'attack', 'funnel', 'megaCannon'],
  red: ['stepLeft', 'stepRight', 'attack', 'funnel', 'barrier', 'avoid'],
  navy: ['stepLeft', 'stepRight', 'attack', 'attack1', 'attack4', 'attack5', 'attack8'],
};

const PAIRS: [ShipColor, ShipColor][] = [
  ['white', 'red'],
  ['white', 'navy'],
  ['red', 'white'],
  ['red', 'navy'],
  ['navy', 'white'],
  ['navy', 'red'],
];

describe.each(['Demo', 'Offline'] as const)('%s mode', (mode) => {
  it.each(PAIRS)('%s vs %s plays the same as the legacy game', { timeout: 60_000 }, (color, enemyColor) => {
    const seed = 20171118;
    const isDemo = mode === 'Demo';
    const legacy = startLegacy(mode, color, enemyColor, seeded(seed));

    const random = seeded(seed);
    const ship = createShip(color, false);
    const enemy = createShip(enemyColor, true);
    let playerCommand: Command | null = null;
    const player: Pilot = { nextCommand: () => playerCommand };
    const duel = new Duel(
      { ship, enemy },
      { ship: isDemo ? createAI(ship, enemy, random) : player, enemy: createAI(enemy, ship, random) },
      { isDemo },
    );

    const playerRandom = seeded(42);
    const commands = PLAYER_COMMANDS[color];
    let ticks = 0;
    while (!duel.outcome && ticks < MAX_TICKS) {
      if (!isDemo) {
        const choice = Math.floor(playerRandom() * commands.length * 4);
        playerCommand = commands[choice] ?? null;
        legacy.game.actions.ship.nextCommand = playerCommand;
      }
      legacy.game.routine();
      duel.tick();
      ticks += 1;
      // The legacy game still executed one last command after the end.
      if (duel.outcome) break;
      const { ships, weapons } = legacy.game;
      expect(newState(ship), `ship at tick ${ticks}`).toEqual(legacyState(ships.ship, weapons.ship));
      expect(newState(enemy), `enemy at tick ${ticks}`).toEqual(
        legacyState(ships.enemy, weapons.enemy),
      );
    }
    expect(ship.hitPoint).toBe(legacy.game.ships.ship.hitPoint);
    expect(enemy.hitPoint).toBe(legacy.game.ships.enemy.hitPoint);
    // Guard against comparing duels where nothing happens.
    expect(ship.hitPoint + enemy.hitPoint).toBeLessThan(200);
    legacy.close();
  });
});
