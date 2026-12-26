import type { Barrier } from './barrier.ts';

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
 * Red Comet's funnel: circles counterclockwise around the point where it was released.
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
  readonly #centerTop: number;

  constructor(top: number, left: number, isEnemy: boolean) {
    this.top = top;
    this.left = left;
    this.centerLeft = left;
    this.theta = isEnemy ? 0 : 180;
    this.#centerTop = top + (isEnemy ? CircleFunnel.RADIUS : -CircleFunnel.RADIUS);
  }

  move(): void {
    const radian = (Math.PI / 180) * this.theta;
    this.top = this.#centerTop - Math.cos(radian) * CircleFunnel.RADIUS;
    this.left = this.centerLeft + Math.sin(radian) * CircleFunnel.RADIUS;
    this.theta -= CircleFunnel.SPEED;
    if (this.theta < 0) this.theta = 360;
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
