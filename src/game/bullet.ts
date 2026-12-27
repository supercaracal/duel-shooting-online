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
  /** How much thinner it makes the barrier of Red Comet. */
  readonly barrierDamage: number = 2;

  constructor(top: number, left: number, isFalling: boolean) {
    this.top = top;
    this.left = left;
    this.isFalling = isFalling;
  }

  /** Where it will reach the target's end of the field. Null while it can still turn. */
  abstract get landingLeft(): number | null;

  /** Returns false when the bullet must be removed. */
  abstract move(target: Target): boolean;
}

export class LinearBullet extends Bullet {
  static readonly SPEED = 10;

  /** Beams wear the barrier down quickly, which gives White Demon a chance against Red Comet. */
  override readonly barrierDamage = 4;

  readonly #speed: number;

  constructor(top: number, left: number, isFalling: boolean, speed = LinearBullet.SPEED) {
    super(top, left, isFalling);
    this.#speed = speed;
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

/** Follows the target slowly, then flies straight and faster once past the middle of the field. */
export class HomingBullet extends Bullet {
  get landingLeft(): number | null {
    return this.#isPastMiddle ? this.left : null;
  }

  move(target: Target): boolean {
    const step = this.isFalling ? 5 : -5;
    if (target.receive(this, step)) return false;
    if (this.#isPastMiddle) {
      this.top += step * 3;
      return true;
    }
    this.top += step;
    if (this.left < target.left) this.left += 10;
    else if (this.left > target.left + 60) this.left -= 10;
    return true;
  }

  get #isPastMiddle(): boolean {
    // Measured at the rear end, so that it follows equally long in both directions.
    const rear = this.isFalling ? this.top : FIELD_HEIGHT - BULLET_SIZE - this.top;
    return rear > FIELD_HEIGHT / 2;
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
