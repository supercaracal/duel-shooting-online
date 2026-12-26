import { type AimedAttack, type Command, type Pilot, isFire } from './command.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { type Random, oneIn, pick, randomBelow } from './random.ts';
import { type NavyShip, type RedShip, SHIP_WIDTH, type Ship, type WhiteShip } from './ship.ts';

/** The field is divided into areas as wide as a ship. */
const AREA_COUNT = FIELD_WIDTH / SHIP_WIDTH;

const areaOf = (ship: Ship): number => Math.floor((ship.left + SHIP_WIDTH / 2) / SHIP_WIDTH);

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
    this.#ticksWithoutFire += 1;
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

  protected abstract decide(recommended: Command): Command;

  /** Moves to the safest area, and attacks once the ship is there. */
  #recommend(): Command {
    const goal = this.#safestArea();
    const areas = [
      areaOf(this.ship),
      Math.floor(this.ship.left / SHIP_WIDTH),
      Math.floor((this.ship.left + SHIP_WIDTH - 1) / SHIP_WIDTH),
    ];
    if (areas.some((area) => goal < area)) return this.ship.isEnemy ? 'stepRight' : 'stepLeft';
    if (areas.some((area) => goal > area)) return this.ship.isEnemy ? 'stepLeft' : 'stepRight';
    return 'attack';
  }

  /** The area where the fewest bullets will land soon. Ties go to the one closest to the enemy. */
  #safestArea(): number {
    const risks = new Array<number>(AREA_COUNT).fill(0);
    for (const { top, left, landingLeft } of this.enemy.bullets) {
      const center = (landingLeft ?? left) + 15;
      const area = Math.min(Math.floor(center / SHIP_WIDTH), AREA_COUNT - 1);
      const risk = risks[area];
      if (risk === undefined) continue;
      risks[area] = risk + Math.floor(FIELD_HEIGHT - Math.abs(top - this.ship.top));
    }
    const enemyArea = areaOf(this.enemy);
    let best = { area: 0, risk: Infinity, distance: Infinity };
    risks.forEach((risk, area) => {
      const distance = Math.abs(area - enemyArea);
      if (risk < best.risk || (risk === best.risk && distance < best.distance)) {
        best = { area, risk, distance };
      }
    });
    return best.area;
  }
}

export class WhiteAI extends AI<WhiteShip> {
  protected readonly maxWait = 3;

  protected decide(recommended: Command): Command {
    if (recommended !== 'attack') return recommended;
    const distance = Math.abs(areaOf(this.enemy) - areaOf(this.ship));
    if (this.ship.megaCannonCooldown === 0 && distance < 3) return 'megaCannon';
    if (distance > 0) return 'funnel';
    if (oneIn(this.random, 49) && oneIn(this.random, 13)) return 'wait';
    return recommended;
  }
}

export class RedAI extends AI<RedShip> {
  protected readonly maxWait = 7;

  protected decide(recommended: Command): Command {
    const { barrier, funnels, isEnemy } = this.ship;
    if (funnels.length < 2) {
      // Places one funnel near each edge first.
      const goal = (funnels.length === 0) === isEnemy ? 1 : 6;
      return areaOf(this.ship) === goal ? 'funnel' : 'stepLeft';
    }
    if (recommended !== 'attack') {
      return oneIn(this.random, 49) && this.#canAvoid(recommended) ? 'avoid' : recommended;
    }
    if (barrier.isReady) return 'barrier';
    if (barrier.isActive || oneIn(this.random, 13)) return 'funnel';
    return recommended;
  }

  /** Dodging only helps when it goes the same way as the step. */
  #canAvoid(step: Command): boolean {
    return (this.ship.chooseDodge(this.enemy) === 'avoidLeft') === (step === 'stepLeft');
  }
}

type Aims = readonly (readonly [AimedAttack, AimedAttack, AimedAttack])[];

/** Aimed attacks to choose from, indexed by the area the enemy is in. */
const LOWER_NAVY_AIMS: Aims = [
  ['attack3', 'attack4', 'attack5'],
  ['attack4', 'attack5', 'attack6'],
  ['attack1', 'attack5', 'attack6'],
  ['attack2', 'attack6', 'attack7'],
  ['attack2', 'attack3', 'attack7'],
  ['attack4', 'attack5', 'attack8'],
  ['attack3', 'attack4', 'attack5'],
  ['attack4', 'attack5', 'attack6'],
];

/** Mirrors the table above except for area 5, where the original game differs. */
const UPPER_NAVY_AIMS: Aims = [
  ['attack6', 'attack5', 'attack4'],
  ['attack5', 'attack4', 'attack3'],
  ['attack8', 'attack4', 'attack3'],
  ['attack7', 'attack3', 'attack2'],
  ['attack7', 'attack6', 'attack2'],
  ['attack6', 'attack5', 'attack1'],
  ['attack6', 'attack5', 'attack4'],
  ['attack5', 'attack4', 'attack3'],
];

export class NavyAI extends AI<NavyShip> {
  protected readonly maxWait = 3;
  #lastEnemyLeft: number | null = null;

  protected decide(recommended: Command): Command {
    const isEnemyStill = this.enemy.left === this.#lastEnemyLeft;
    this.#lastEnemyLeft = this.enemy.left;
    // The aimed attacks anticipate a move, so they miss an enemy that stands still.
    if (recommended !== 'attack' || isEnemyStill || oneIn(this.random, 2)) return recommended;
    const aims = (this.ship.isEnemy ? UPPER_NAVY_AIMS : LOWER_NAVY_AIMS)[areaOf(this.enemy)];
    return aims ? pick(this.random, aims) : recommended;
  }
}

export function createAI(
  ship: WhiteShip | RedShip | NavyShip,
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
  }
}
