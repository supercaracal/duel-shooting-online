import { BULLET_SIZE, FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';

export interface Target {
  readonly left: number;
  /** Returns true when the bullet is used up: it hit something or left the field. */
  receive(bullet: Bullet, verticalStep: number): boolean;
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

  /** True for the mega cannon and the full burst, whose bullets are faster than the others. */
  get isFast(): boolean {
    return this.#speed > LinearBullet.SPEED;
  }

  get landingLeft(): number {
    return this.left;
  }

  move(target: Target): boolean {
    const step = this.isFalling ? this.#speed : -this.#speed;
    if (target.receive(this, step)) return false;
    this.top += step;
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

  move(target: Target): boolean {
    this.#count += 1;
    if (target.receive(this, this.#topStep)) return false;
    const count = this.#count;
    const linearLeft = this.#startLeft + this.#leftStep * count;
    this.top = this.#startTop + (this.#topStep * count * count) / BezierBullet.DURATION;
    this.left = linearLeft + ((this.#targetLeft - linearLeft) * count) / BezierBullet.DURATION;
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

  move(target: Target): boolean {
    if (target.receive(this, this.#topStep)) return false;
    this.top += this.#topStep;
    this.left += this.#leftStep;
    return this.left > -BULLET_SIZE && this.left < FIELD_WIDTH;
  }
}

/**
 * Swings out to one side and comes back in to where the target was when it was fired. Two of them on
 * opposite sides close in on the target like pincers.
 */
export class PincerBullet extends Bullet {
  static readonly SPEED = 10;
  /** How far it swings out from the straight line. */
  static readonly BULGE = 80;

  readonly landingLeft: number;
  readonly #startTop: number;
  readonly #startLeft: number;
  readonly #height: number;
  readonly #bulge: number;
  #count = 0;

  /** The side is -1 to swing out to the left of the field, and 1 to the right. */
  constructor(
    start: { top: number; left: number },
    targetLeft: number,
    isFalling: boolean,
    side: -1 | 1,
  ) {
    super(start.top, start.left, isFalling);
    this.#startTop = start.top;
    this.#startLeft = start.left;
    // Around the middle of a ship, like AimedBullet.
    this.#height = (isFalling ? FIELD_HEIGHT - BULLET_SIZE - 45 : 45) - start.top;
    this.#bulge = side * PincerBullet.BULGE;
    this.landingLeft = targetLeft + 30;
  }

  move(target: Target): boolean {
    const step = this.isFalling ? PincerBullet.SPEED : -PincerBullet.SPEED;
    if (target.receive(this, step)) return false;
    this.#count += 1;
    // 1 once it reaches the target. After that it flies on, past the other bullet.
    const progress = (step * this.#count) / this.#height;
    this.top = this.#startTop + step * this.#count;
    this.left =
      this.#startLeft +
      (this.landingLeft - this.#startLeft) * progress +
      this.#bulge * Math.sin(Math.PI * progress);
    return true;
  }
}
