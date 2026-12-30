import type { Barrier } from './barrier.ts';

/** From the middle of a drone to the middle of a bullet right in front of it. */
const MUZZLE_DISTANCE = 30;

/** The white ship's drone: chases the target, fires once, then returns to its carrier. */
export class SliderDrone {
  readonly top: number;
  left: number;
  #isReturning = false;

  constructor(top: number, left: number) {
    this.top = top;
    this.left = left;
  }

  move(carrierLeft: number, targetLeft: number): 'flying' | 'fired' | 'returned' {
    const destination = (this.#isReturning ? carrierLeft : targetLeft) + 30;
    if (Math.abs(destination - this.left) < 30) {
      if (this.#isReturning) return 'returned';
      this.#isReturning = true;
      return 'fired';
    }
    this.left += destination > this.left ? 10 : -10;
    return 'flying';
  }
}

/**
 * The red ship's drone: circles counterclockwise around the point where it was released, and always
 * faces straight ahead.
 * Both ships' drones turn the same way, because the opponent sees the field rotated by
 * 180 degrees, which preserves the direction of rotation.
 */
export class CircleDrone {
  static readonly RADIUS = 70;
  static readonly SPEED = 3;

  top: number;
  left: number;
  centerLeft: number;
  /** Degrees. 0 is the top of the circle. */
  theta: number;
  /** Direction of the muzzle in radians. 0 is up. */
  readonly angle: number;
  readonly #centerTop: number;
  readonly #isEnemy: boolean;

  constructor(top: number, left: number, isEnemy: boolean) {
    this.top = top;
    this.left = left;
    this.centerLeft = left;
    this.theta = isEnemy ? 0 : 180;
    this.angle = isEnemy ? Math.PI : 0;
    this.#isEnemy = isEnemy;
    this.#centerTop = top + (isEnemy ? CircleDrone.RADIUS : -CircleDrone.RADIUS);
  }

  /** Where a bullet leaves it. */
  get muzzle(): { top: number; left: number } {
    return {
      top: this.top + (this.#isEnemy ? MUZZLE_DISTANCE : -MUZZLE_DISTANCE),
      left: this.left,
    };
  }

  move(): void {
    const radian = (Math.PI / 180) * this.theta;
    this.top = this.#centerTop - Math.cos(radian) * CircleDrone.RADIUS;
    this.left = this.centerLeft + Math.sin(radian) * CircleDrone.RADIUS;
    this.theta = (this.theta - CircleDrone.SPEED + 360) % 360;
  }
}

/** Decoration beside the red ship: spins while idle and faces forward behind the barrier. */
export class DefenceDrone {
  readonly side: 'left' | 'right';
  readonly #activeAngle: number;
  angle: number;

  constructor(side: 'left' | 'right', isEnemy: boolean) {
    this.side = side;
    this.angle = side === 'left' ? 135 : 225;
    this.#activeAngle = (side === 'left') === isEnemy ? 270 : 90;
  }

  move(barrier: Barrier): void {
    if (barrier.isActive) {
      this.angle = this.#activeAngle;
    } else if (this.side === 'left') {
      this.angle = this.angle > 360 ? 1 : this.angle + 1;
    } else {
      this.angle = this.angle < 0 ? 359 : this.angle - 1;
    }
  }
}
