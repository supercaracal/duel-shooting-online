import { FIELD_HEIGHT } from './field.ts';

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

  /** Returns false when the bullet must be removed. */
  abstract move(target: Target): boolean;
}

export class LinearBullet extends Bullet {
  move(target: Target): boolean {
    const step = this.isFalling ? 10 : -10;
    if (target.receive(this, step)) return false;
    this.top += step;
    return true;
  }
}

/** Follows the target slowly, then flies straight and faster once past the middle of the field. */
export class HomingBullet extends Bullet {
  move(target: Target): boolean {
    const step = this.isFalling ? 5 : -5;
    if (target.receive(this, step)) return false;
    const middle = FIELD_HEIGHT / 2;
    const isPastMiddle = this.isFalling ? this.top > middle : this.top < middle;
    if (isPastMiddle) {
      this.top += step * 3;
      return true;
    }
    this.top += step;
    if (this.left < target.left) this.left += 10;
    else if (this.left > target.left + 60) this.left -= 10;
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
