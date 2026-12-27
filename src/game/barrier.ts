import type { Bullet } from './bullet.ts';
import { BULLET_SIZE, FIELD_HEIGHT } from './field.ts';

/** Red Comet's I-Field. It gets thinner with every hit and has to cool down once broken. */
export class Barrier {
  static readonly COOLDOWN = 250;
  static readonly FULL_HEIGHT = 20;

  isActive = false;
  height = Barrier.FULL_HEIGHT;
  cooldown = 0;

  get isReady(): boolean {
    return !this.isActive && this.cooldown === 0;
  }

  /** Returns true when it was actually raised. */
  raise(): boolean {
    if (!this.isReady) return false;
    this.height = Barrier.FULL_HEIGHT;
    this.isActive = true;
    return true;
  }

  tick(): void {
    if (this.cooldown > 0) this.cooldown -= 1;
  }

  receive(bullet: Bullet, verticalStep: number, shipLeft: number): boolean {
    if (!this.isActive) return false;
    const nextTop = bullet.top + verticalStep;
    const isReached = bullet.isFalling ? nextTop > FIELD_HEIGHT - 110 : nextTop < 80;
    // It sticks out by 5px on both sides of the ship.
    const isCovered = bullet.left > shipLeft - 5 - BULLET_SIZE && bullet.left < shipLeft + 95;
    if (!isReached || !isCovered) return false;
    this.height -= bullet.barrierDamage;
    if (this.height <= 0) {
      this.isActive = false;
      this.cooldown = Barrier.COOLDOWN;
    }
    return true;
  }
}

/**
 * Olive Tank's barrier: two layers, each as strong as the one of Red Comet. It can be put away at
 * any time, but keeps its damage, and recovers only while it is allowed to rest.
 */
export class DoubleBarrier {
  static readonly LAYER_HEIGHT = Barrier.FULL_HEIGHT;
  static readonly FULL_STRENGTH = DoubleBarrier.LAYER_HEIGHT * 2;
  /** Distance between the two layers. */
  static readonly LAYER_GAP = 28;
  /** Recovers from nothing in the time that Red Comet has to wait. */
  static readonly RECOVERY = DoubleBarrier.FULL_STRENGTH / Barrier.COOLDOWN;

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
    this.strength = Math.max(this.strength - bullet.barrierDamage, 0);
    if (this.strength === 0) {
      this.isActive = false;
      this.isBroken = true;
    }
    return true;
  }
}
