import { Barrier } from './barrier.ts';
import { BezierBullet, type Bullet, HomingBullet, LinearBullet, type Target } from './bullet.ts';
import { type Command, type DodgeCommand, isDodge, isFire, isStep } from './command.ts';
import { AREA_COUNT, AREA_WIDTH, BULLET_SIZE, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';
import { CircleFunnel, DefenceFunnel, SliderFunnel } from './funnel.ts';

export const SHIP_WIDTH = 90;
export const SHIP_HEIGHT = 60;

const isWithinField = (shipLeft: number): boolean =>
  shipLeft >= 0 && shipLeft <= FIELD_WIDTH - SHIP_WIDTH;

/** Bullets that overlap a part of a ship by this much or less miss it. */
const GRAZE_WIDTH = 5;

/** Whether a bullet is in the column of a ship, given the left of both. */
const isInColumn = (bulletLeft: number, shipLeft: number): boolean =>
  bulletLeft > shipLeft - BULLET_SIZE + GRAZE_WIDTH &&
  bulletLeft < shipLeft + SHIP_WIDTH - GRAZE_WIDTH;

export type ShipColor = 'white' | 'red' | 'navy';

/** Things that happen in the game logic, for the view to show or play. */
export type ShipEvent =
  | { type: 'hit' | 'lose' | 'attack' | 'megaCannon' | 'funnelGo' | 'funnelAttack' | 'barrier' }
  | { type: 'avoid'; fromLeft: number; toLeft: number };

export type ShipEventListener = (ship: Ship, event: ShipEvent) => void;

/**
 * The enemy ship is at the top facing down and starts from the left edge.
 * Its left and right are reversed, because commands are given from the pilot's point of view.
 */
export abstract class Ship implements Target {
  static readonly MAX_HIT_POINT = 100;

  abstract readonly color: ShipColor;
  /** Ticks between shots, so that nobody gains from tapping faster or from a faster key repeat. */
  abstract readonly fireInterval: number;
  readonly isEnemy: boolean;
  readonly top: number;
  left: number;
  hitPoint = Ship.MAX_HIT_POINT;
  /** Ticks until the ship can fire again. */
  reload = 0;
  bullets: Bullet[] = [];
  #direction: -1 | 0 | 1 = 0;
  readonly #listener: ShipEventListener;

  constructor(isEnemy: boolean, listener: ShipEventListener = () => undefined) {
    this.isEnemy = isEnemy;
    this.top = isEnemy ? 0 : FIELD_HEIGHT - SHIP_HEIGHT;
    this.left = isEnemy ? 0 : FIELD_WIDTH - SHIP_WIDTH;
    this.#listener = listener;
  }

  /** Ignores commands that the ship does not support. */
  execute(command: Command, target: Ship): void {
    if (isStep(command)) {
      this.#direction = this.directionOf(command === 'stepRight');
    } else {
      if (!this.isReady(command)) return;
      if (isFire(command)) this.reload = this.fireInterval;
      this.act(command, target);
    }
  }

  /** False while the fire interval, or the dodge interval of Red Comet, has not passed yet. */
  isReady(command: Command): boolean {
    return !isFire(command) || this.reload === 0;
  }

  /** A ship keeps moving after a step command until it is halted. */
  halt(): void {
    this.#direction = 0;
  }

  move(): void {
    const next = this.left + 10 * this.#direction;
    this.left = Math.min(Math.max(next, 0), FIELD_WIDTH - SHIP_WIDTH);
  }

  moveWeapons(target: Target): void {
    if (this.reload > 0) this.reload -= 1;
    this.bullets = this.bullets.filter((bullet) => bullet.move(target));
  }

  receive(bullet: Bullet, verticalStep: number): boolean {
    const nextTop = bullet.top + verticalStep;
    if (isInColumn(bullet.left, this.left)) {
      const offset = bullet.left - this.left;
      // The nose in the middle sticks out farther than the wings.
      const reach = offset > GRAZE_WIDTH && offset < 60 - GRAZE_WIDTH ? 60 : 30;
      const isHit = bullet.isFalling ? nextTop > FIELD_HEIGHT - BULLET_SIZE - reach : nextTop < reach;
      if (isHit) {
        this.#damage();
        return true;
      }
    }
    return nextTop < 0 || nextTop > FIELD_HEIGHT - BULLET_SIZE;
  }

  /** Vertical distance of a bullet from the front half of the ship. */
  distanceTo(bulletTop: number): number {
    return Math.abs(bulletTop - (this.isEnemy ? SHIP_HEIGHT - BULLET_SIZE : this.top));
  }

  protected abstract act(command: Command, target: Ship): void;

  /** Turns the pilot's left or right into a direction on the field. */
  protected directionOf(isRight: boolean): -1 | 1 {
    return isRight === this.isEnemy ? -1 : 1;
  }

  protected emit(event: ShipEvent): void {
    this.#listener(this, event);
  }

  /** Top of a 30px object placed right in front of the ship. */
  protected get muzzleTop(): number {
    return this.isEnemy ? SHIP_HEIGHT : this.top - 30;
  }

  protected get muzzleLeft(): number {
    return this.left + 30;
  }

  #damage(): void {
    if (this.hitPoint < 1) return;
    this.hitPoint -= 1;
    this.emit({ type: this.hitPoint === 0 ? 'lose' : 'hit' });
  }
}

/** White Demon */
export class WhiteShip extends Ship {
  static readonly MAX_FUNNELS = 5;
  static readonly MEGA_CANNON_COOLDOWN = 250;
  static readonly MEGA_CANNON_DURATION = 29;
  /** Faster than the other shots of the ship. */
  static readonly MEGA_CANNON_SPEED = 13;

  readonly color = 'white';
  readonly fireInterval = 8;
  funnels: SliderFunnel[] = [];
  megaCannonCooldown = 0;
  #megaCannonRemaining = 0;

  override moveWeapons(target: Target): void {
    if (this.megaCannonCooldown > 0) this.megaCannonCooldown -= 1;
    if (this.#megaCannonRemaining > 0) {
      if (this.#megaCannonRemaining % 3 === 0) {
        for (const offset of [0, 30, 60]) {
          this.#shoot(this.muzzleTop, this.left + offset, WhiteShip.MEGA_CANNON_SPEED);
        }
      }
      this.#megaCannonRemaining -= 1;
    }
    super.moveWeapons(target);
    // After the bullets, so that a bullet fired by a funnel starts moving in the next tick.
    this.funnels = this.funnels.filter((funnel) => {
      const state = funnel.move(this.left, target.left);
      if (state === 'fired') {
        this.#shoot(funnel.top + (this.isEnemy ? 30 : -30), funnel.left);
        this.emit({ type: 'funnelAttack' });
      }
      return state !== 'returned';
    });
  }

  protected act(command: Command): void {
    switch (command) {
      case 'attack':
        this.#shoot(this.muzzleTop, this.muzzleLeft);
        this.emit({ type: 'attack' });
        break;
      case 'funnel':
        if (this.funnels.length >= WhiteShip.MAX_FUNNELS) return;
        this.funnels.push(new SliderFunnel(this.muzzleTop, this.muzzleLeft));
        this.emit({ type: 'funnelGo' });
        break;
      case 'megaCannon':
        if (this.megaCannonCooldown > 0) return;
        this.megaCannonCooldown = WhiteShip.MEGA_CANNON_COOLDOWN;
        this.#megaCannonRemaining = WhiteShip.MEGA_CANNON_DURATION;
        this.emit({ type: 'megaCannon' });
        break;
    }
  }

  #shoot(top: number, left: number, speed?: number): void {
    this.bullets.push(new LinearBullet(top, left, this.isEnemy, speed));
  }
}

/** Red Comet */
export class RedShip extends Ship {
  static readonly MAX_FUNNELS = 2;
  /** Ticks between dodges. Separate from the fire interval, so that shooting never blocks it. */
  static readonly DODGE_INTERVAL = 6;

  readonly color = 'red';
  readonly fireInterval = 12;
  readonly barrier = new Barrier();
  readonly defences: readonly DefenceFunnel[];
  funnels: CircleFunnel[] = [];
  /** Ticks until the ship can dodge again. */
  dodgeCooldown = 0;

  constructor(isEnemy: boolean, listener?: ShipEventListener) {
    super(isEnemy, listener);
    this.defences = [new DefenceFunnel('left', isEnemy), new DefenceFunnel('right', isEnemy)];
  }

  override isReady(command: Command): boolean {
    return isDodge(command) ? this.dodgeCooldown === 0 : super.isReady(command);
  }

  override moveWeapons(target: Target): void {
    if (this.dodgeCooldown > 0) this.dodgeCooldown -= 1;
    for (const funnel of this.funnels) funnel.move();
    this.barrier.tick();
    for (const defence of this.defences) defence.move(this.barrier);
    super.moveWeapons(target);
  }

  /** Picks the side with fewer and more distant bullets. Ties go to the center. */
  chooseDodge(target: Ship): DodgeCommand {
    const towardsRight = this.directionOf(true) * SHIP_WIDTH;
    const riskOnLeft = this.#riskAt(this.left - towardsRight, target.bullets);
    const riskOnRight = this.#riskAt(this.left + towardsRight, target.bullets);
    if (riskOnLeft !== riskOnRight) return riskOnLeft < riskOnRight ? 'avoidLeft' : 'avoidRight';
    const isOnLeftHalf = this.left + SHIP_WIDTH / 2 < FIELD_WIDTH / 2;
    return isOnLeftHalf === this.isEnemy ? 'avoidLeft' : 'avoidRight';
  }

  override receive(bullet: Bullet, verticalStep: number): boolean {
    return (
      this.barrier.receive(bullet, verticalStep, this.left) || super.receive(bullet, verticalStep)
    );
  }

  protected act(command: Command, target: Ship): void {
    switch (command) {
      case 'attack':
        if (this.barrier.isActive) return;
        this.#shoot(this.muzzleTop, this.muzzleLeft);
        this.emit({ type: 'attack' });
        break;
      case 'funnel':
        this.#useFunnel();
        break;
      case 'barrier':
        if (this.barrier.raise()) this.emit({ type: 'barrier' });
        break;
      case 'avoid':
        this.#avoid(this.chooseDodge(target));
        break;
      case 'avoidLeft':
      case 'avoidRight':
        this.#avoid(command);
        break;
    }
  }

  /** Releases a funnel, or attacks with all of them once they are out. */
  #useFunnel(): void {
    if (this.funnels.length < RedShip.MAX_FUNNELS) {
      this.funnels.push(new CircleFunnel(this.muzzleTop, this.muzzleLeft, this.isEnemy));
      this.emit({ type: 'funnelGo' });
      return;
    }
    for (const { top, left } of this.funnels) this.#shoot(top + (this.isEnemy ? 30 : -30), left);
    this.emit({ type: 'funnelAttack' });
  }

  /** Jumps by the width of the ship. */
  #avoid(command: DodgeCommand): void {
    const fromLeft = this.left;
    const toLeft = fromLeft + this.directionOf(command === 'avoidRight') * SHIP_WIDTH;
    if (!isWithinField(toLeft)) return;
    this.left = toLeft;
    this.dodgeCooldown = RedShip.DODGE_INTERVAL;
    this.emit({ type: 'avoid', fromLeft, toLeft });
  }

  /** The closer a bullet is, the less time there is to get out of its way after the jump. */
  #riskAt(left: number, bullets: readonly Bullet[]): number {
    if (!isWithinField(left)) return Infinity;
    let risk = 0;
    for (const { top, landingLeft } of bullets) {
      // A bullet that can still turn follows the ship to either side.
      if (landingLeft === null || !isInColumn(landingLeft, left)) continue;
      risk += 1 / (SHIP_HEIGHT + this.distanceTo(top));
    }
    return risk;
  }

  #shoot(top: number, left: number): void {
    this.bullets.push(new HomingBullet(top, left, this.isEnemy));
  }
}

/** Dark Emperor */
export class NavyShip extends Ship {
  readonly color = 'navy';
  readonly fireInterval = 8;

  protected act(command: Command, target: Target): void {
    if (command === 'attack') {
      for (const offset of [-60, 30, 120]) this.#shoot(target.left + offset);
    } else if (command.startsWith('attack')) {
      // attack1 to attack8 aim at the areas from left to right, seen from the pilot.
      const area = Number(command.slice('attack'.length)) - 1;
      const areaFromLeft = this.isEnemy ? AREA_COUNT - 1 - area : area;
      this.#shoot((areaFromLeft + 0.5) * AREA_WIDTH - 15);
    } else {
      return;
    }
    this.emit({ type: 'attack' });
  }

  #shoot(targetLeft: number): void {
    const start = { top: this.muzzleTop, left: this.muzzleLeft };
    const end = { top: this.isEnemy ? FIELD_HEIGHT - 90 : SHIP_HEIGHT, left: targetLeft };
    this.bullets.push(new BezierBullet(start, end, this.isEnemy));
  }
}

export function createShip(
  color: ShipColor,
  isEnemy: boolean,
  listener?: ShipEventListener,
): WhiteShip | RedShip | NavyShip {
  switch (color) {
    case 'white':
      return new WhiteShip(isEnemy, listener);
    case 'red':
      return new RedShip(isEnemy, listener);
    case 'navy':
      return new NavyShip(isEnemy, listener);
  }
}
