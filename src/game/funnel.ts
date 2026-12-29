import type { Barrier } from './barrier.ts';
import { FIELD_HEIGHT } from './field.ts';

/** From the middle of a funnel to the middle of a bullet right in front of it. */
const MUZZLE_DISTANCE = 30;

/** White Demon's funnel: chases the target, fires once, then returns to its carrier. */
export class SliderFunnel {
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
 * Red Comet's funnel: circles counterclockwise around the point where it was released, and always
 * faces the target.
 * Both ships' funnels turn the same way, because the opponent sees the field rotated by
 * 180 degrees, which preserves the direction of rotation.
 */
export class CircleFunnel {
  static readonly RADIUS = 70;
  static readonly SPEED = 3;

  top: number;
  left: number;
  centerLeft: number;
  /** Degrees. 0 is the top of the circle. */
  theta: number;
  /** Direction of the muzzle in radians. 0 is up, and it grows clockwise. */
  angle: number;
  readonly #centerTop: number;
  readonly #isEnemy: boolean;

  constructor(top: number, left: number, isEnemy: boolean) {
    this.top = top;
    this.left = left;
    this.centerLeft = left;
    this.theta = isEnemy ? 0 : 180;
    this.angle = isEnemy ? Math.PI : 0;
    this.#isEnemy = isEnemy;
    this.#centerTop = top + (isEnemy ? CircleFunnel.RADIUS : -CircleFunnel.RADIUS);
  }

  /** Where a bullet leaves it. */
  get muzzle(): { top: number; left: number } {
    return {
      top: this.top - Math.cos(this.angle) * MUZZLE_DISTANCE,
      left: this.left + Math.sin(this.angle) * MUZZLE_DISTANCE,
    };
  }

  move(target: { readonly left: number }): void {
    const radian = (Math.PI / 180) * this.theta;
    this.top = this.#centerTop - Math.cos(radian) * CircleFunnel.RADIUS;
    this.left = this.centerLeft + Math.sin(radian) * CircleFunnel.RADIUS;
    this.theta = (this.theta - CircleFunnel.SPEED + 360) % 360;
    this.aimAt(target);
  }

  aimAt(target: { readonly left: number }): void {
    // From middle to middle. A ship is 90px wide and 60px high.
    const x = target.left + 45 - (this.left + 15);
    const y = (this.#isEnemy ? FIELD_HEIGHT - 30 : 30) - (this.top + 15);
    this.angle = Math.atan2(x, -y);
  }
}

/** Decoration beside Red Comet: spins while idle and faces forward behind the barrier. */
export class DefenceFunnel {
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
