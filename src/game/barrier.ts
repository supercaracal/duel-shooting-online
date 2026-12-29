import type { Bullet } from './bullet.ts';
import { BULLET_SIZE, FIELD_HEIGHT } from './field.ts';

/**
 * The red ship's barrier. It gets thinner with every hit. It can be put away at any time, but keeps
 * its damage, and recovers only while it is away.
 */
export class Barrier {
  static readonly FULL_HEIGHT = 20;
  /** How much thinner every hit makes it, whatever the bullet. */
  static readonly HIT_DAMAGE = 2;
  /** Ticks to recover from nothing. */
  static readonly RECOVERY_TICKS = 250;

  isActive = false;
  height = Barrier.FULL_HEIGHT;
  /** Once broken, it cannot be used until it has fully recovered. */
  isBroken = false;

  get isReady(): boolean {
    return !this.isActive && !this.isBroken;
  }

  /** Returns true when it was actually raised. */
  raise(): boolean {
    if (!this.isReady) return false;
    this.isActive = true;
    return true;
  }

  lower(): void {
    this.isActive = false;
  }

  tick(): void {
    if (this.isActive) return;
    const step = Barrier.FULL_HEIGHT / Barrier.RECOVERY_TICKS;
    this.height = Math.min(this.height + step, Barrier.FULL_HEIGHT);
    if (this.height === Barrier.FULL_HEIGHT) this.isBroken = false;
  }

  receive(bullet: Bullet, verticalStep: number, shipLeft: number): boolean {
    if (!this.isActive) return false;
    const nextTop = bullet.top + verticalStep;
    const isReached = bullet.isFalling ? nextTop > FIELD_HEIGHT - 110 : nextTop < 80;
    // It sticks out by 5px on both sides of the ship.
    const isCovered = bullet.left > shipLeft - 5 - BULLET_SIZE && bullet.left < shipLeft + 95;
    if (!isReached || !isCovered) return false;
    this.height = Math.max(this.height - Barrier.HIT_DAMAGE, 0);
    if (this.height === 0) {
      this.isActive = false;
      this.isBroken = true;
    }
    return true;
  }
}

/**
 * The olive ship's barrier: two layers, each as strong as the one of the red ship. It recovers in
 * the same way, but only while it is allowed to rest.
 */
export class DoubleBarrier {
  static readonly LAYER_HEIGHT = Barrier.FULL_HEIGHT;
  static readonly FULL_STRENGTH = DoubleBarrier.LAYER_HEIGHT * 2;
  /** Distance between the two layers. */
  static readonly LAYER_GAP = 28;
  /** Recovers from nothing in the same time as the one of the red ship. */
  static readonly RECOVERY = DoubleBarrier.FULL_STRENGTH / Barrier.RECOVERY_TICKS;

  isActive = false;
  strength = DoubleBarrier.FULL_STRENGTH;
  /** Once broken, it cannot be used until it has fully recovered. */
  isBroken = false;

  /** From the inner layer to the outer one. The outer one takes the hits first. */
  get layerHeights(): readonly [number, number] {
    const inner = Math.min(this.strength, DoubleBarrier.LAYER_HEIGHT);
    return [inner, this.strength - inner];
  }

  raise(): void {
    if (!this.isBroken) this.isActive = true;
  }

  lower(): void {
    this.isActive = false;
  }

  tick(isResting: boolean): void {
    if (this.isActive || !(isResting || this.isBroken)) return;
    this.strength = Math.min(this.strength + DoubleBarrier.RECOVERY, DoubleBarrier.FULL_STRENGTH);
    if (this.strength === DoubleBarrier.FULL_STRENGTH) this.isBroken = false;
  }

  receive(bullet: Bullet, verticalStep: number, shipLeft: number): boolean {
    if (!this.isActive) return false;
    const reach = 80 + (this.layerHeights[1] > 0 ? DoubleBarrier.LAYER_GAP : 0);
    const nextTop = bullet.top + verticalStep;
    const isReached = bullet.isFalling
      ? nextTop > FIELD_HEIGHT - BULLET_SIZE - reach
      : nextTop < reach;
    const isCovered = bullet.left > shipLeft - 5 - BULLET_SIZE && bullet.left < shipLeft + 95;
    if (!isReached || !isCovered) return false;
    this.strength = Math.max(this.strength - Barrier.HIT_DAMAGE, 0);
    if (this.strength === 0) {
      this.isActive = false;
      this.isBroken = true;
    }
    return true;
  }
}
