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
