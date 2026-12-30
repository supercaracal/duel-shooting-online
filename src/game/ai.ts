import { BezierBullet, type Bullet } from './bullet.ts';
import type { AimedAttack, Command, Pilot, StepCommand } from './command.ts';
import { AREA_COUNT, AREA_WIDTH, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { type Random, randomBelow } from './random.ts';
import {
  type NavyShip,
  type OliveShip,
  RedShip,
  SHIP_WIDTH,
  type Ship,
  WhiteShip,
  isTouching,
  isWithinField,
} from './ship.ts';

const MAX_LEFT = FIELD_WIDTH - SHIP_WIDTH;

/**
 * Ticks to wait before it thinks again, picked at random. About as fast as a person can react, and
 * the same for every ship.
 */
const MIN_WAIT = 6;
const MAX_WAIT = 12;

/**
 * The share of the bullets it notices at all. It keeps crossing the field, which alone gets it out of
 * the way of most bullets, so a duel would take minutes if it saw every one of them.
 */
const NOTICE = 0.1;

/** Ticks before a bullet arrives in which an AI may still notice it, too late for most steps. */
const LAST_MOMENT = 14;

/** It cannot stop more precisely than this, because it moves on until it thinks again. */
const ARRIVAL_DISTANCE = 60;

/** More than any bullet needs to cross the field. */
const MAX_FLIGHT_TICKS = 100;

/** How long it considers to move on before it stops, in ticks. */
const STEP_TICKS = [10, 20, 30];

/** The farthest it can get by stepping or dodging, and the width of the ship. */
const REACH = 10 * 30 + SHIP_WIDTH * 2;

interface Moment {
  /** Counted from the beginning of the duel. */
  tick: number;
  nextTop: number;
  bullet: { left: number; isFalling: boolean };
}

/** The moments at which a bullet can touch a ship, if that one is in the same column. */
function follow(bullet: Bullet, now: number): Moment[] {
  const moments: Moment[] = [];
  const { isFalling, verticalStep } = bullet;
  for (let tick = 1; tick <= MAX_FLIGHT_TICKS; tick += 1) {
    const { top, left } = bullet.positionAfter(tick - 1);
    const nextTop = top + verticalStep;
    // Where the nose of a ship begins.
    if (isFalling ? nextTop > FIELD_HEIGHT - 90 : nextTop < 60) {
      moments.push({ tick: now + tick, nextTop, bullet: { left, isFalling } });
    }
    if (nextTop < 0 || nextTop > FIELD_HEIGHT - 30) break;
  }
  return moments;
}

interface Outlook {
  /** Hits to expect if it stays where it is. */
  stayRisk: number;
  /** Hits to expect even if it moves as well as it can. */
  risk: number;
  /** The move that leads to that risk. */
  move: StepCommand | 'wait';
  /** Whether it can stop for a moment to shoot without taking more hits. */
  canPause: boolean;
  /** Hits to expect within the last moment if it carries on towards its goal. */
  courseRisk: number;
}

/**
 * Every AI crosses the field from side to side, gets out of the way of the bullets that would hit,
 * and attacks whenever it can afford to stop. An enemy that keeps moving is rarely still in front
 * of it when a shot arrives, so they fire as much as they can instead of waiting for a good aim.
 * They differ only in how they use their weapons, and none of them looks at the kind of ship it is
 * up against.
 */
abstract class AI<T extends Ship> implements Pilot {
  protected readonly ship: T;
  protected readonly enemy: Ship;
  protected readonly random: Random;
  /** Where it is heading for. */
  protected goalLeft: number;
  protected readonly notice: number = NOTICE;
  /** The share of the bullets it missed that it notices at the last moment after all. */
  protected readonly lateNotice: number = 0;
  /** Ticks before a bullet arrives that count as the last moment. */
  protected readonly lastMoment: number = LAST_MOMENT;
  /** Which way the enemy has moved since it thought the last time. 0 if it has not. */
  protected enemyHeading = 0;
  #enemyLeftBefore: number | null = null;
  #wait = 0;
  /** What it does right after a shot, without thinking again. */
  #followUp: Command | null = null;
  #now = 0;
  /** The path of a bullet never changes, so it is calculated only once. */
  readonly #paths = new WeakMap<Bullet, Moment[]>();
  /** Paths of the bullets that are close enough to matter. */
  #threats: Moment[][] = [];
  /** Whether it notices a bullet is decided once when it appears, and once more at the last moment. */
  readonly #noticed = new WeakMap<Bullet, boolean | 'not yet'>();

  constructor(ship: T, enemy: Ship, random: Random) {
    this.ship = ship;
    this.enemy = enemy;
    this.random = random;
    this.goalLeft = ship.left;
  }

  nextCommand(): Command | null {
    this.#now += 1;
    if (this.#wait > 0) {
      this.#wait -= 1;
      const followUp = this.#followUp;
      this.#followUp = null;
      return followUp;
    }
    this.#wait = MIN_WAIT + randomBelow(this.random, MAX_WAIT - MIN_WAIT + 1);
    if (this.hasArrived) this.goalLeft = this.#pickGoal();
    this.enemyHeading = Math.sign(this.enemy.left - (this.#enemyLeftBefore ?? this.enemy.left));
    this.#enemyLeftBefore = this.enemy.left;
    this.#threats = this.#findThreats();
    const outlook = this.#look();
    const defence = this.isInDanger(outlook) ? this.defend(outlook) : null;
    const action = defence ?? (outlook.canPause ? this.attack(outlook) : null);
    if (!action) return outlook.move;
    // A dodge has already taken it to where it wants to be.
    this.#followUp = action === 'avoid' ? null : outlook.move;
    return action;
  }

  /** Counted from the beginning of the duel. */
  protected get now(): number {
    return this.#now;
  }

  protected get hasArrived(): boolean {
    return Math.abs(this.ship.left - this.goalLeft) < ARRIVAL_DISTANCE;
  }

  /** Whether to defend itself with more than a move. */
  protected isInDanger({ risk }: Outlook): boolean {
    return risk > 0;
  }

  /** What to do about hits that moving cannot prevent. Null if there is nothing. */
  protected abstract defend(outlook: Outlook): Command | null;

  /** Null if there is nothing worth stopping for. */
  protected abstract attack(outlook: Outlook): Command | null;

  /** Which way it is heading for. */
  protected get direction(): -1 | 1 {
    return this.goalLeft > this.ship.left ? 1 : -1;
  }

  /** Whether a shot straight ahead has a chance to hit. */
  protected get isFacingEnemy(): boolean {
    return Math.abs(this.enemy.left - this.ship.left) < SHIP_WIDTH * 2;
  }

  /** Hits to expect if it is at the given place now, and moves as well as it can from there. */
  protected riskFrom(left: number, delay = 0): number {
    const stayRisk = this.#riskOf(left, 0, 0, delay);
    if (stayRisk === 0) return 0;
    return Math.min(
      stayRisk,
      this.#riskOfStep(left, -1, delay),
      this.#riskOfStep(left, 1, delay),
    );
  }

  /** Far enough away to make use of the whole width. */
  #pickGoal(): number {
    let goal = this.random() * MAX_LEFT;
    while (Math.abs(goal - this.ship.left) < MAX_LEFT / 3) goal = this.random() * MAX_LEFT;
    return goal;
  }

  #findThreats(): Moment[][] {
    return this.enemy.bullets
      .map((bullet) => {
        const path = this.#paths.get(bullet) ?? follow(bullet, this.#now);
        this.#paths.set(bullet, path);
        return this.#notices(bullet, path) ? path : [];
      })
      .filter((path) => path.some(({ bullet }) => Math.abs(bullet.left - this.ship.left) < REACH));
  }

  #notices(bullet: Bullet, path: readonly Moment[]): boolean {
    let noticed = this.#noticed.get(bullet);
    if (noticed === undefined) {
      noticed = this.random() < this.notice || (this.lateNotice > 0 ? 'not yet' : false);
    }
    const [first] = path;
    if (noticed === 'not yet' && first && first.tick - this.#now <= this.lastMoment) {
      noticed = this.random() < this.lateNotice;
    }
    this.#noticed.set(bullet, noticed);
    return noticed === true;
  }

  #look(): Outlook {
    const { left, isEnemy } = this.ship;
    const { direction } = this;
    const stepTo = (side: -1 | 1): StepCommand => ((side === 1) === isEnemy ? 'stepLeft' : 'stepRight');
    const stayRisk = this.#riskOf(left, 0, 0, 0);
    const back = direction === 1 ? -1 : 1;
    let best: Pick<Outlook, 'risk' | 'move'> = {
      risk: this.#riskOfStep(left, direction, 0),
      move: stepTo(direction),
    };
    if (stayRisk < best.risk) best = { risk: stayRisk, move: 'wait' };
    const backRisk = this.#riskOfStep(left, back, 0);
    if (backRisk < best.risk) best = { risk: backRisk, move: stepTo(back) };
    const courseRisk = this.#riskOf(left, direction, this.lastMoment, 0, this.lastMoment);
    return { ...best, stayRisk, courseRisk, canPause: this.riskFrom(left, 1) <= best.risk };
  }

  #riskOfStep(left: number, direction: -1 | 1, delay: number): number {
    let risk = Infinity;
    for (const ticks of STEP_TICKS) {
      risk = Math.min(risk, this.#riskOf(left, direction, ticks, delay));
      if (risk === 0) break;
    }
    return risk;
  }

  /**
   * Hits to expect if it starts to move after the delay and stops after the given ticks. Only those
   * within the given ticks from now count.
   */
  #riskOf(
    left: number,
    direction: -1 | 0 | 1,
    ticks: number,
    delay: number,
    within = Infinity,
  ): number {
    const start = this.#now + delay;
    const isHit = ({ tick, nextTop, bullet }: Moment): boolean => {
      if (tick <= this.#now || tick - this.#now > within) return false;
      const distance = 10 * Math.min(Math.max(tick - start, 0), ticks);
      const next = Math.min(Math.max(left + direction * distance, 0), MAX_LEFT);
      return isTouching(bullet, nextTop, next);
    };
    return this.#threats.filter((path) => path.some(isHit)).length;
  }
}

/** Farther away than this, the white AI saves its heavy cannon, which would mostly miss. */
const FAR_DISTANCE = 350;

/** How often the white AI fires its main gun in place of a drone at a medium distance. */
const WHITE_GUN_SHARE = 0.5;

/**
 * Chooses its weapons by the distance to the enemy: drones from far away, the heavy cannon from
 * closer, mixed with drones and the main gun, and the heavy cannon and the main gun in front of it.
 */
export class WhiteAI extends AI<WhiteShip> {
  protected defend(): null {
    return null;
  }

  protected attack(): Command | null {
    const { ship, isFacingEnemy } = this;
    const isFar = Math.abs(this.enemy.left - ship.left) > FAR_DISTANCE;
    // The heavy cannon moves with the ship, so its bullets spread over all the way it goes meanwhile.
    // An enemy that stands still does not run into them, so it has to be right in front.
    const isInRange = this.enemyHeading === 0 ? isFacingEnemy : !isFar;
    if (ship.heavyCannonCooldown === 0 && isInRange) return 'heavyCannon';
    if (ship.reload > 0) return null;
    if (isFacingEnemy || ship.drones.length === WhiteShip.MAX_DRONES) return 'attack';
    if (isFar) return 'drone';
    // A drone flies to the front of the enemy, which hits for sure only if that one stands still.
    return this.enemyHeading === 0 || this.random() >= WHITE_GUN_SHARE ? 'drone' : 'attack';
  }
}

/**
 * Raises its barrier against bullets it notices at the last moment, and dodges them while the
 * barrier recovers. It stays behind the barrier for as long as its drones can attack, and shoots by
 * itself only in front of the enemy while they reload, which does not take long.
 */
export class RedAI extends AI<RedShip> {
  protected override readonly lateNotice = 0.06;

  /** The barrier costs less than a change of course, so it does not wait until a move cannot help. */
  protected override isInDanger({ risk, courseRisk }: Outlook): boolean {
    return risk > 0 || courseRisk > 0;
  }

  protected defend({ risk, courseRisk }: Outlook): Command | null {
    const { ship } = this;
    if (ship.barrier.isActive) return null;
    if (ship.barrier.isReady) return 'barrier';
    // The barrier is recovering.
    if (!ship.isReady('avoid')) return null;
    const isRight = ship.chooseDodge(this.enemy) === 'avoidRight';
    const left = ship.left + (isRight === ship.isEnemy ? -1 : 1) * SHIP_WIDTH;
    const isSafer = isWithinField(left) && this.riskFrom(left) < Math.max(risk, courseRisk);
    return isSafer ? 'avoid' : null;
  }

  protected attack({ stayRisk }: Outlook): Command | null {
    const { barrier, drones, reload, isEnemy, droneAmmo } = this.ship;
    const hasAllDrones = drones.length === RedShip.MAX_DRONES;
    // The drones attack from behind the barrier, but the ship cannot shoot by itself there.
    const canAttackCovered = hasAllDrones && droneAmmo > 0;
    if (barrier.isActive && stayRisk === 0 && !canAttackCovered) return 'barrier';
    if (reload > 0) return null;
    if (!hasAllDrones) {
      // Places one drone on each side first, beginning with the one where it starts.
      const area = (drones.length === 0) === isEnemy ? 2 : AREA_COUNT - 3;
      this.goalLeft = (area + 0.5) * AREA_WIDTH - SHIP_WIDTH / 2;
      return this.hasArrived ? 'drone' : null;
    }
    if (droneAmmo > 0) return 'drone';
    return !barrier.isActive && this.isFacingEnemy ? 'attack' : null;
  }
}

/** The opponent in the training mode. It never shoots, and only moves, dodges and uses its barrier. */
export class DefensiveRedAI extends RedAI {
  protected override attack({ stayRisk }: Outlook): Command | null {
    return this.ship.barrier.isActive && stayRisk === 0 ? 'barrier' : null;
  }
}

const AIMED_ATTACKS = [
  'attack1',
  'attack2',
  'attack3',
  'attack4',
  'attack5',
  'attack6',
  'attack7',
  'attack8',
] as const satisfies readonly AimedAttack[];

/** How often the navy AI takes a single aimed shot, which hits less than its three shots at once. */
const AIMED_SHARE = 0.5;

/** How far a ship gets while a shot of the navy AI is on its way. */
const LEAD_DISTANCE = 10 * BezierBullet.DURATION;

/** Noticed bullets coming at the olive AI at which it takes cover behind its barrier. */
const COVER_RISK = 1;

/**
 * Ticks before a bullet arrives in which the olive AI may still notice it. Earlier than the others,
 * because its barrier needs about half a second to come up.
 */
const OLIVE_LAST_MOMENT = 30;

/** Ticks without any such bullet after which the olive AI comes out again. */
const CALM_TICKS = 40;

/**
 * The olive AI never stays behind its barrier for longer than a second and a half. It looks only every
 * MAX_WAIT + 1 ticks at most, both when the barrier comes up and when it is time to put it away.
 */
const MAX_COVER_TICKS = 94 - (MAX_WAIT + 1) * 2;

/** Ticks for which the olive AI stays out after that, so that it gets to attack. */
const REST_TICKS = 60;

/**
 * Hits from anywhere, so it never has to face the enemy. Its three shots at once land around where
 * the enemy is, and its aimed shot where the enemy will be if it keeps going.
 */
export class NavyAI extends AI<NavyShip> {
  protected defend(): null {
    return null;
  }

  protected attack(): Command | null {
    if (this.ship.reload > 0) return null;
    // There is nowhere to aim ahead of an enemy that stands still.
    if (this.enemyHeading === 0 || this.random() >= AIMED_SHARE) return 'attack';
    const min = SHIP_WIDTH / 2;
    const max = FIELD_WIDTH - SHIP_WIDTH / 2;
    let center = this.enemy.left + SHIP_WIDTH / 2 + this.enemyHeading * LEAD_DISTANCE;
    // It cannot go on beyond the edge of the field, so it is expected to come back from there.
    if (center < min) center = 2 * min - center;
    if (center > max) center = 2 * max - center;
    const area = Math.floor(center / AREA_WIDTH);
    const target = this.ship.isEnemy ? AREA_COUNT - 1 - area : area;
    return AIMED_ATTACKS[target] ?? 'attack';
  }
}

/**
 * Attacks with everything it has. It notices some of the bullets it missed while its barrier can
 * still come up, takes cover behind it while it is under fire, and comes out once that has died
 * down.
 */
export class OliveAI extends AI<OliveShip> {
  protected override readonly lateNotice = 0.06;
  protected override readonly lastMoment = OLIVE_LAST_MOMENT;
  /** The last tick at which it saw a bullet coming at it. */
  #underFireAt = -Infinity;
  /** The tick at which it saw its barrier up for the first time. Null while it is away. */
  #coveredAt: number | null = null;
  #restUntil = 0;

  protected override isInDanger({ risk, stayRisk }: Outlook): boolean {
    if (stayRisk > 0) this.#underFireAt = this.now;
    if (!this.ship.barrier.isActive) this.#coveredAt = null;
    else this.#coveredAt ??= this.now;
    if (this.#coveredAt !== null && this.now - this.#coveredAt >= MAX_COVER_TICKS) {
      this.#restUntil = this.now + REST_TICKS;
      return true;
    }
    if (this.now < this.#restUntil) return false;
    return risk > 0 || stayRisk >= COVER_RISK;
  }

  /** The barrier takes a moment to come up, so the first bullets may still hit. */
  protected defend(): Command | null {
    const { barrier, isGuarding, isBursting } = this.ship;
    // It has been behind the barrier for long enough.
    if (this.now < this.#restUntil) return isGuarding ? 'barrier' : null;
    return isGuarding || isBursting || barrier.isBroken ? null : 'barrier';
  }

  protected attack(): Command | null {
    const { isGuarding, isBursting, burstCooldown, canLaunchDrones, drones, reload } = this.ship;
    // Every attack puts the barrier away.
    const isCalm = this.now - this.#underFireAt >= CALM_TICKS || this.now < this.#restUntil;
    if (isBursting || (isGuarding && !isCalm)) return null;
    if (burstCooldown === 0 && this.isFacingEnemy) return 'burst';
    if (reload > 0) return null;
    if (canLaunchDrones || drones.some(({ canShoot }) => canShoot)) return 'drone';
    if (isGuarding) return 'barrier';
    return 'attack';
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
