import { BULLET_SIZE, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';

export interface Target {
  readonly left: number;
  /** Returns true when the bullet is used up: it hit something or left the field. */
  receive(bullet: Bullet, verticalStep: number): boolean;
}

export interface Position {
  top: number;
  left: number;
}

export abstract class Bullet {
  top: number;
  left: number;
  /** True when it flies downwards, that is, when the upper ship fired it. */
  readonly isFalling: boolean;

  constructor(top: number, left: number, isFalling: boolean) {
    this.top = top;
    this.left = left;
    this.isFalling = isFalling;
  }

  /** Where it will reach the target's end of the field. */
  abstract get landingLeft(): number;

  /** How far down it goes in the tick in which it hits or misses. Negative if it flies upwards. */
  abstract get verticalStep(): number;

  /** Where it will be if nothing gets in its way, for the AI to tell what will hit. */
  abstract positionAfter(ticks: number): Position;

  /** Returns false when the bullet must be removed. */
  abstract move(target: Target): boolean;
}

export class LinearBullet extends Bullet {
  static readonly SPEED = 10;

  readonly #speed: number;

  constructor(top: number, left: number, isFalling: boolean, speed = LinearBullet.SPEED) {
    super(top, left, isFalling);
    this.#speed = speed;
  }

  /** True for the heavy cannon and the burst, whose bullets are faster than the others. */
  get isFast(): boolean {
    return this.#speed > LinearBullet.SPEED;
  }

  get landingLeft(): number {
    return this.left;
  }

  get verticalStep(): number {
    return this.isFalling ? this.#speed : -this.#speed;
  }

  positionAfter(ticks: number): Position {
    return { top: this.top + this.verticalStep * ticks, left: this.left };
  }

  move(target: Target): boolean {
    if (target.receive(this, this.verticalStep)) return false;
    this.top += this.verticalStep;
    return true;
  }
}

/** Accelerates along a curve towards a fixed position. */
export class BezierBullet extends Bullet {
  static readonly DURATION = 40;

  readonly #startTop: number;
  readonly #startLeft: number;
  readonly #targetLeft: number;
  readonly #topStep: number;
  readonly #leftStep: number;
  #count = 0;

  constructor(
    start: { top: number; left: number },
    end: { top: number; left: number },
    isFalling: boolean,
  ) {
    super(start.top, start.left, isFalling);
    this.#startTop = start.top;
    this.#startLeft = start.left;
    this.#targetLeft = end.left;
    this.#topStep = (end.top - start.top) / BezierBullet.DURATION;
    this.#leftStep = (end.left - start.left) / BezierBullet.DURATION;
  }

  get landingLeft(): number {
    return this.#targetLeft;
  }

  get verticalStep(): number {
    return this.#topStep;
  }

  positionAfter(ticks: number): Position {
    const count = this.#count + ticks;
    const linearLeft = this.#startLeft + this.#leftStep * count;
    return {
      top: this.#startTop + (this.#topStep * count * count) / BezierBullet.DURATION,
      left: linearLeft + ((this.#targetLeft - linearLeft) * count) / BezierBullet.DURATION,
    };
  }

  move(target: Target): boolean {
    if (target.receive(this, this.#topStep)) return false;
    const { top, left } = this.positionAfter(1);
    this.#count += 1;
    this.top = top;
    this.left = left;
    return true;
  }
}

/** Flies straight, and diagonally if need be, to where the target was when it was fired. */
export class AimedBullet extends Bullet {
  static readonly SPEED = 10;

  readonly landingLeft: number;
  readonly #topStep: number;
  readonly #leftStep: number;

  constructor(start: { top: number; left: number }, targetLeft: number, isFalling: boolean) {
    super(start.top, start.left, isFalling);
    // Around the middle of a ship, whose center is 30px to the right of its left edge for a bullet.
    const height = (isFalling ? FIELD_HEIGHT - BULLET_SIZE - 45 : 45) - start.top;
    const width = targetLeft + 30 - start.left;
    const distance = Math.hypot(height, width);
    this.landingLeft = targetLeft + 30;
    this.#topStep = (height / distance) * AimedBullet.SPEED;
    this.#leftStep = (width / distance) * AimedBullet.SPEED;
  }

  get verticalStep(): number {
    return this.#topStep;
  }

  positionAfter(ticks: number): Position {
    return { top: this.top + this.#topStep * ticks, left: this.left + this.#leftStep * ticks };
  }

  move(target: Target): boolean {
    if (target.receive(this, this.#topStep)) return false;
    this.top += this.#topStep;
    this.left += this.#leftStep;
    return this.left > -BULLET_SIZE && this.left < FIELD_WIDTH;
  }
}
