import { LinearBullet } from './bullet.ts';
import { type AimedAttack, type Command, type Pilot, isFire } from './command.ts';
import { AREA_COUNT, AREA_WIDTH, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { type Random, oneIn, pick, randomBelow } from './random.ts';
import {
  type NavyShip,
  OliveShip,
  RedShip,
  SHIP_WIDTH,
  type Ship,
  type WhiteShip,
  isInColumn,
  isWithinField,
} from './ship.ts';

const areaOf = (ship: Ship): number => Math.floor((ship.left + SHIP_WIDTH / 2) / AREA_WIDTH);

/** Without this, an AI under constant fire would dodge forever and never shoot. */
const MAX_TICKS_WITHOUT_FIRE = 8;

abstract class AI<T extends Ship> implements Pilot {
  protected readonly ship: T;
  protected readonly enemy: Ship;
  protected readonly random: Random;
  /** Upper bound of the random wait between commands, in ticks. */
  protected abstract readonly maxWait: number;
  #wait = 0;
  #ticksWithoutFire = 0;

  constructor(ship: T, enemy: Ship, random: Random) {
    this.ship = ship;
    this.enemy = enemy;
    this.random = random;
  }

  nextCommand(): Command | null {
    this.#ticksWithoutFire = this.canFire ? this.#ticksWithoutFire + 1 : 0;
    if (this.#wait > 0) {
      this.#wait -= 1;
      return null;
    }
    this.#wait = randomBelow(this.random, this.maxWait);
    const isOverdue = this.#ticksWithoutFire > MAX_TICKS_WITHOUT_FIRE;
    const command = this.decide(isOverdue ? 'attack' : this.#recommend());
    if (isFire(command)) this.#ticksWithoutFire = 0;
    return command;
  }

  /** While false, there is no reason to stop dodging for a shot. */
  protected get canFire(): boolean {
    return true;
  }

  protected abstract decide(recommended: Command): Command;

  /** How many bullets are close and will land within the given distance of the ship's center. */
  protected countThreats(reach = SHIP_WIDTH): number {
    return this.enemy.bullets.filter(
      ({ top, landingLeft }) =>
        this.ship.distanceTo(top) < 250 &&
        Math.abs(landingLeft + 15 - (this.ship.left + SHIP_WIDTH / 2)) < reach,
    ).length;
  }

  /** Moves to the safest area, and attacks once the ship is there. */
  #recommend(): Command {
    const goalLeft = (this.#safestArea() + 0.5) * AREA_WIDTH - SHIP_WIDTH / 2;
    const offset = this.ship.left - goalLeft;
    // A ship moves by 10px, so it cannot always stop right at the center of an area.
    if (offset >= 5) return this.ship.isEnemy ? 'stepRight' : 'stepLeft';
    if (offset <= -5) return this.ship.isEnemy ? 'stepLeft' : 'stepRight';
    return 'attack';
  }

  /** Of the areas that are equally safe, it goes to the one closest to this one. */
  protected get favoriteArea(): number {
    return areaOf(this.enemy);
  }

  /**
   * The area where the fewest bullets will land soon. Ties go to the one closest to the favorite
   * area, then to the pilot's left.
   */
  #safestArea(): number {
    const risks = new Array<number>(AREA_COUNT).fill(0);
    for (const { top, landingLeft } of this.enemy.bullets) {
      const center = landingLeft + 15;
      const area = Math.min(Math.floor(center / AREA_WIDTH), AREA_COUNT - 1);
      const risk = risks[area];
      if (risk === undefined) continue;
      risks[area] = risk + Math.floor(FIELD_HEIGHT - this.ship.distanceTo(top));
    }
    const { favoriteArea } = this;
    let best = { area: 0, risk: Infinity, distance: Infinity };
    const areas = risks.map((risk, area) => ({ area, risk }));
    if (this.ship.isEnemy) areas.reverse();
    for (const { area, risk } of areas) {
      const distance = Math.abs(area - favoriteArea);
      if (risk < best.risk || (risk === best.risk && distance < best.distance)) {
        best = { area, risk, distance };
      }
    }
    return best.area;
  }
}

export class WhiteAI extends AI<WhiteShip> {
  protected readonly maxWait = 3;

  /**
   * Its drones can hit from anywhere, so it does not go in front of the red ship while that one can
   * attack with its own drones. Their bullets close in on wherever the ship is.
   */
  protected override get favoriteArea(): number {
    const { ship, enemy } = this;
    const staysAway = enemy instanceof RedShip && enemy.droneAmmo > 0;
    return staysAway ? areaOf(ship) : super.favoriteArea;
  }

  protected decide(recommended: Command): Command {
    if (recommended !== 'attack') return recommended;
    const distance = Math.abs(areaOf(this.enemy) - areaOf(this.ship));
    if (this.ship.heavyCannonCooldown === 0 && distance < 3) return 'heavyCannon';
    if (distance > 0) return 'drone';
    if (oneIn(this.random, 49) && oneIn(this.random, 13)) return 'wait';
    return recommended;
  }
}

export class RedAI extends AI<RedShip> {
  protected readonly maxWait = 5;

  protected decide(recommended: Command): Command {
    const { barrier, drones, droneAmmo, isEnemy } = this.ship;
    if (drones.length < 2) {
      // Places one drone near each edge first.
      const goal = (drones.length === 0) === isEnemy ? 1 : 6;
      return areaOf(this.ship) === goal ? 'drone' : 'stepLeft';
    }
    if (recommended !== 'attack') {
      return oneIn(this.random, 6) && this.#canAvoid(recommended) ? 'avoid' : recommended;
    }
    // It can only shoot by itself while the drones reload, and not behind the barrier.
    if (droneAmmo === 0) return barrier.isActive ? 'barrier' : recommended;
    if (barrier.isReady) return 'barrier';
    if (barrier.isActive || oneIn(this.random, 13)) return 'drone';
    return recommended;
  }

  /** Dodging only helps when it goes the same way as the step. */
  #canAvoid(step: Command): boolean {
    if (!this.ship.isReady('avoid')) return false;
    return (this.ship.chooseDodge(this.enemy) === 'avoidLeft') === (step === 'stepLeft');
  }
}

/** The opponent in the training mode. It never shoots, and only moves, dodges and uses its barrier. */
export class DefensiveRedAI extends AI<RedShip> {
  protected readonly maxWait = 5;

  protected override get canFire(): boolean {
    return false;
  }

  protected decide(recommended: Command): Command {
    const { barrier } = this.ship;
    const threats = this.countThreats();
    if (threats > 0 && barrier.isReady) return 'barrier';
    // The barrier takes the hits, so there is no need to jump away from them. Without it, dodging
    // every time would make the ship too hard to hit.
    const canAvoid = !barrier.isActive && this.ship.isReady('avoid');
    if (threats > 0 && canAvoid && oneIn(this.random, 3)) return 'avoid';
    return recommended === 'attack' ? 'wait' : recommended;
  }
}

type Aims = readonly (readonly [AimedAttack, AimedAttack, AimedAttack])[];

/** Aimed attacks to choose from, indexed by the area the enemy is in, seen from the pilot. */
const NAVY_AIMS: Aims = [
  ['attack3', 'attack4', 'attack5'],
  ['attack4', 'attack5', 'attack6'],
  ['attack1', 'attack5', 'attack6'],
  ['attack2', 'attack6', 'attack7'],
  ['attack2', 'attack3', 'attack7'],
  ['attack3', 'attack4', 'attack8'],
  ['attack3', 'attack4', 'attack5'],
  ['attack4', 'attack5', 'attack6'],
];

export class NavyAI extends AI<NavyShip> {
  protected readonly maxWait = 3;
  /**
   * Hits by a heavy cannon or a burst before the ship does nothing but get out of it. Fewer
   * make it beat the white ship, and more let it take nearly every bullet.
   */
  static readonly #HITS_BEFORE_ESCAPE = 8;

  /**
   * Ticks before the drones of the red ship are back when it approaches again. If it stayed away
   * all the time, the red ship would hardly ever win.
   */
  static readonly #APPROACH_TICKS = 72;

  #lastEnemyLeft: number | null = null;
  /** Hit points when the current heavy cannon or burst began. */
  #hitPointBefore: number | null = null;

  /**
   * It can hit from anywhere, so it does not go in front of the red ship while that one can only
   * shoot straight ahead.
   */
  protected override get favoriteArea(): number {
    const { ship, enemy } = this;
    const staysAway = enemy instanceof RedShip && enemy.droneCooldown > NavyAI.#APPROACH_TICKS;
    return staysAway ? areaOf(ship) : super.favoriteArea;
  }

  protected decide(recommended: Command): Command {
    return this.#escape(recommended) ?? this.#fight(recommended);
  }

  /** Null unless the ship has to get or stay out of a heavy cannon or a burst. */
  #escape(recommended: Command): Command | null {
    const columns = this.enemy.bullets
      .filter((bullet) => bullet instanceof LinearBullet && bullet.isFast)
      .map(({ left }) => left);
    if (columns.length === 0) {
      this.#hitPointBefore = null;
      return null;
    }
    this.#hitPointBefore ??= this.ship.hitPoint;
    if (this.#hitPointBefore - this.ship.hitPoint < NavyAI.#HITS_BEFORE_ESCAPE) return null;

    const isSafeAfter = (step: Command, distance: number): boolean => {
      const direction = (step === 'stepRight') === this.ship.isEnemy ? -1 : 1;
      const left = this.ship.left + direction * distance;
      return isWithinField(left) && !columns.some((column) => isInColumn(column, left));
    };
    if (isSafeAfter('stepLeft', 0)) {
      if (recommended !== 'stepLeft' && recommended !== 'stepRight') return null;
      // The ship moves on until the next command, which can take a few ticks.
      const isSafe = [10, 20, 30].every((distance) => isSafeAfter(recommended, distance));
      return isSafe ? null : 'attack';
    }
    for (let distance = 10; distance < FIELD_WIDTH; distance += 10) {
      if (isSafeAfter('stepLeft', distance)) return 'stepLeft';
      if (isSafeAfter('stepRight', distance)) return 'stepRight';
    }
    return null;
  }

  #fight(recommended: Command): Command {
    const isEnemyStill = this.enemy.left === this.#lastEnemyLeft;
    this.#lastEnemyLeft = this.enemy.left;
    // The aimed attacks anticipate a move, so they miss an enemy that stands still.
    if (recommended !== 'attack' || isEnemyStill || oneIn(this.random, 2)) return recommended;
    const area = areaOf(this.enemy);
    const aims = NAVY_AIMS[this.ship.isEnemy ? AREA_COUNT - 1 - area : area];
    return aims ? pick(this.random, aims) : recommended;
  }
}

export class OliveAI extends AI<OliveShip> {
  protected readonly maxWait = 3;
  /** How many ticks ahead it checks whether a bullet will hit. The barrier needs time to come up. */
  static readonly #FORESIGHT = 25;
  /** Wider than the ship, so that it does not put the barrier away between two volleys. */
  static readonly #GUARD_REACH = SHIP_WIDTH * 1.5;

  protected override get canFire(): boolean {
    return !this.ship.isGuarding && !this.ship.isBursting;
  }

  protected decide(recommended: Command): Command {
    const { barrier, isGuarding, isBursting, burstCooldown, canLaunchDrones, drones } = this.ship;
    if (isBursting) return recommended === 'attack' ? 'wait' : recommended;
    // Calling back drones that are on the attack would waste it, and leave the ship standing still
    // while it sends them out and calls them back over and over.
    const isAttacking = drones.some((drone) => drone.isAttacking);
    const canGuard = !isGuarding && !barrier.isBroken && !isAttacking;
    if (canGuard && !this.#canDodge(recommended)) return 'barrier';
    // The barrier moves with the ship, so it goes on dodging behind it.
    if (recommended !== 'attack') return recommended;
    if (isGuarding && this.countThreats(OliveAI.#GUARD_REACH) > 0) return 'wait';
    // From here on, the ship is safe. Both attacks with the drones put the barrier away.
    const distance = Math.abs(areaOf(this.enemy) - areaOf(this.ship));
    if (burstCooldown === 0 && distance < 3) return 'burst';
    // Mixes in shots of its own. Volleys in quick succession would beat the other ships too often.
    if (drones.some(({ canShoot }) => canShoot) && oneIn(this.random, 4)) return 'drone';
    if (canLaunchDrones) return 'drone';
    return isGuarding ? 'barrier' : 'attack';
  }

  /** Whether the ship gets out of the way of every bullet in time if it does as recommended. */
  #canDodge(recommended: Command): boolean {
    const isStepping = recommended === 'stepLeft' || recommended === 'stepRight';
    const direction = (recommended === 'stepRight') === this.ship.isEnemy ? -1 : 1;
    return !this.enemy.bullets.some((bullet) => {
      const isFast = bullet instanceof LinearBullet && bullet.isFast;
      const speed = isFast ? OliveShip.BURST_SPEED : LinearBullet.SPEED;
      const ticks = this.ship.distanceTo(bullet.top) / speed;
      if (ticks > OliveAI.#FORESIGHT) return false;
      const next = this.ship.left + (isStepping ? direction * 10 * ticks : 0);
      const left = Math.min(Math.max(next, 0), FIELD_WIDTH - SHIP_WIDTH);
      return isInColumn(bullet.landingLeft, left);
    });
  }
}

export function createAI(
  ship: WhiteShip | RedShip | NavyShip | OliveShip,
  enemy: Ship,
  random: Random,
): Pilot {
  switch (ship.color) {
    case 'white':
      return new WhiteAI(ship, enemy, random);
    case 'red':
      return new RedAI(ship, enemy, random);
    case 'navy':
      return new NavyAI(ship, enemy, random);
    case 'olive':
      return new OliveAI(ship, enemy, random);
  }
}
