import { DoubleBarrier } from './barrier.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from './field.ts';

const SIZE = 30;
const MAX_SPEED = 11;
/** Low, so that it swings around in curves instead of turning on the spot. */
const ACCELERATION = 0.9;
/** Higher, because it has to keep up with a ship that changes direction at once. */
const STATION_ACCELERATION = 3;
/** Radians per tick. */
const TURN_SPEED = 0.2;
const LAUNCH_SPEED = 7;
const LAUNCH_INTERVAL = 5;
const RECOIL = 4;
/** Ticks between the shots of the four drones, which makes a volley look less mechanical. */
const SHOT_INTERVAL = 2;
/** How far it darts to the side and back after each shot. */
const DART = { right: 45, back: 14 };

/** Where each drone hovers during an attack, from the pilot's point of view. */
const FORMATION = [
  { right: -70, back: 22 },
  { right: -190, back: -8 },
  { right: 70, back: -14 },
  { right: 190, back: 12 },
] as const;
const FORMATION_REACH = 215;

/** The center of a formation, moved so far that all of it stays within the field. */
const keepWithinField = (center: number, reach: number): number =>
  Math.min(Math.max(center, reach), FIELD_WIDTH - reach);

interface Carrier {
  readonly top: number;
  readonly left: number;
}

export const LIVING_DRONE_PHASES = [
  'stored',
  'attacking',
  'guarding',
  'bursting',
  'returning',
] as const;
type Phase = (typeof LIVING_DRONE_PHASES)[number];

/** Everything that decides how a drone goes on, for the online mode. */
export interface LivingDroneState {
  phase: Phase;
  top: number;
  left: number;
  angle: number;
  speedX: number;
  speedY: number;
  ammo: number;
  age: number;
  launchDelay: number;
  shotDelay: number | null;
  hasArrived: boolean;
  isOnStation: boolean;
}

/**
 * The olive ship's drone. It steers towards its goal with limited speed and acceleration, and sways
 * on the way. Nothing here is random, so that both players of an online duel can see the same.
 */
export class LivingDrone {
  static readonly COUNT = FORMATION.length;
  static readonly MAX_AMMO = 5;
  /**
   * Distance between the drones during the burst, with the ship in the middle. Even without the
   * ship in between, two of them are too close together for a ship to slip through.
   */
  static readonly BURST_GAP = 45;
  /** From the center of the drones to the outer side of the outer ones during the burst. */
  static readonly BURST_REACH = LivingDrone.BURST_GAP * 2 + SIZE / 2;
  static readonly MAX_LAUNCH_DELAY = 1 + LAUNCH_INTERVAL * 3;
  static readonly MAX_SHOT_DELAY = 1 + (LivingDrone.COUNT - 1) * SHOT_INTERVAL;

  top = 0;
  left = 0;
  /** Direction of the muzzle in radians. 0 is up, and it grows clockwise. */
  angle = 0;
  /** Shots left. It is refilled in the ship or at its place around it. */
  ammo = LivingDrone.MAX_AMMO;
  /** Whether it has reached its place around the ship, for the barrier or the burst. */
  isOnStation = false;
  readonly #index: number;
  /** -1 for the upper ship, whose view of the field is rotated by 180 degrees. */
  readonly #orientation: -1 | 1;
  /** -1 for the pilot's left shoulder. */
  readonly #shoulder: -1 | 1;
  #phase: Phase = 'stored';
  #speedX = 0;
  #speedY = 0;
  #age = 0;
  #launchDelay = 0;
  #hasArrived = false;
  /** Ticks until it fires. Null while it has not been told to. */
  #shotDelay: number | null = null;
  #lastCarrierLeft: number | null = null;

  constructor(index: number, isEnemy: boolean) {
    this.#index = index;
    this.#orientation = isEnemy ? -1 : 1;
    this.#shoulder = index < 2 ? -1 : 1;
  }

  capture(): LivingDroneState {
    return {
      phase: this.#phase,
      top: this.top,
      left: this.left,
      angle: Math.atan2(Math.sin(this.angle), Math.cos(this.angle)),
      speedX: this.#speedX,
      speedY: this.#speedY,
      ammo: this.ammo,
      age: this.#age,
      launchDelay: this.#launchDelay,
      shotDelay: this.#shotDelay,
      hasArrived: this.#hasArrived,
      isOnStation: this.isOnStation,
    };
  }

  /** The carrier is where the ship was when the state was captured. */
  restore(state: LivingDroneState, carrier: { readonly left: number }): void {
    this.#phase = state.phase;
    this.top = state.top;
    this.left = state.left;
    this.angle = state.angle;
    this.#speedX = state.speedX;
    this.#speedY = state.speedY;
    this.ammo = state.ammo;
    this.#age = state.age;
    this.#launchDelay = state.launchDelay;
    this.#shotDelay = state.shotDelay;
    this.#hasArrived = state.hasArrived;
    this.isOnStation = state.isOnStation;
    this.#lastCarrierLeft = carrier.left;
  }

  get isStored(): boolean {
    return this.#phase === 'stored';
  }

  get isAttacking(): boolean {
    return this.#phase === 'attacking';
  }

  /** False as long as it is still hidden in the ship. */
  get isVisible(): boolean {
    return !this.isStored && this.#launchDelay === 0;
  }

  attack(): void {
    this.#leave('attacking');
  }

  /** Whether it hovers in the middle of the field and waits to be told to shoot. */
  get canShoot(): boolean {
    return this.isAttacking && this.#hasArrived && this.#shotDelay === null;
  }

  shoot(): void {
    if (this.canShoot) this.#shotDelay = 1 + this.#index * SHOT_INTERVAL;
  }

  guard(): void {
    this.#leave('guarding');
  }

  lineUp(): void {
    this.#leave('bursting');
  }

  recall(): void {
    if (this.isStored) return;
    if (this.#launchDelay > 0) this.#store();
    else this.#phase = 'returning';
    this.isOnStation = false;
  }

  /** Returns true in the tick in which it fires. */
  move(carrier: Carrier, target: { readonly left: number }): boolean {
    const carrierStep = carrier.left - (this.#lastCarrierLeft ?? carrier.left);
    this.#lastCarrierLeft = carrier.left;
    const shoulder = {
      x: carrier.left + 45 + 30 * this.#shoulder * this.#orientation,
      y: carrier.top + 30,
    };
    if (this.isStored) return false;
    if (this.#launchDelay > 0) {
      this.#launchDelay -= 1;
      this.#place(shoulder.x, shoulder.y);
      return false;
    }
    this.#age += 1;

    switch (this.#phase) {
      case 'attacking':
        return this.#attackMove(target);
      case 'guarding':
      case 'bursting':
        this.#stationMove(carrier, carrier.left - carrierStep);
        return false;
      default: {
        const distance = this.#steer(shoulder.x, shoulder.y, ACCELERATION * 1.5, carrierStep);
        this.#turnTo(this.#speedX, this.#speedY);
        if (distance < 16) this.#store();
        return false;
      }
    }
  }

  get #x(): number {
    return this.left + SIZE / 2;
  }

  get #y(): number {
    return this.top + SIZE / 2;
  }

  #place(x: number, y: number): void {
    this.left = x - SIZE / 2;
    this.top = y - SIZE / 2;
  }

  #leave(phase: 'attacking' | 'guarding' | 'bursting'): void {
    if (this.isStored) {
      this.#launchDelay =
        1 + (this.#index % 2) * LAUNCH_INTERVAL * 2 + (this.#index >> 1) * LAUNCH_INTERVAL;
      this.#age = 0;
      // Slips out sideways before it turns towards its goal.
      this.#speedX = LAUNCH_SPEED * this.#shoulder * this.#orientation;
      this.#speedY = 0;
      this.angle = Math.atan2(this.#speedX, 0);
    }
    this.#phase = phase;
    this.#hasArrived = false;
    this.#shotDelay = null;
    this.isOnStation = false;
  }

  #store(): void {
    this.#phase = 'stored';
    this.#launchDelay = 0;
    this.ammo = LivingDrone.MAX_AMMO;
  }

  /** Swims to its place around the ship, then moves as one with it and only sways on the spot. */
  #stationMove(carrier: Carrier, lastCarrierLeft: number): void {
    const { right, front, faceRight, faceFront } = this.#station;
    const center = this.#stationCenter(carrier.left);
    const centerStep = center - this.#stationCenter(lastCarrierLeft);
    const x = center + right * this.#orientation;
    const y = carrier.top + 30 - front * this.#orientation;
    if (this.isOnStation) {
      this.#place(this.#x + centerStep, this.#y);
      this.#steer(x, y + this.#wave(0.09) * 4 * this.#orientation, STATION_ACCELERATION, 0);
    } else if (this.#steer(x, y, STATION_ACCELERATION, centerStep) < 16) {
      this.isOnStation = true;
      this.ammo = LivingDrone.MAX_AMMO;
      // From here on, the speed is relative to the center.
      this.#speedX -= centerStep;
    }
    // It can still overshoot its place a little.
    if (this.isOnStation && this.#phase === 'bursting') {
      this.#place(keepWithinField(this.#x, SIZE / 2), this.#y);
    }
    // Looks around a little.
    const nod = this.isOnStation ? this.#wave(0.06) * 0.15 : 0;
    this.#turnTo(
      (faceRight + nod * faceFront) * this.#orientation,
      (nod * faceRight - faceFront) * this.#orientation,
    );
  }

  /** The middle of the ship. For the burst, the drones stop at the edge while the ship goes on. */
  #stationCenter(carrierLeft: number): number {
    const center = carrierLeft + 45;
    return this.#phase === 'bursting' ? keepWithinField(center, LivingDrone.BURST_REACH) : center;
  }

  /** Relative to the center above, from the pilot's point of view. */
  get #station(): { right: number; front: number; faceRight: number; faceFront: number } {
    const isOuter = this.#index % 2;
    if (this.#phase === 'bursting') {
      const right = this.#shoulder * (1 + isOuter) * LivingDrone.BURST_GAP;
      return { right, front: 45, faceRight: 0, faceFront: 1 };
    }
    // Faces the barrier between the drones.
    const front = 45 + isOuter * DoubleBarrier.LAYER_GAP;
    return { right: 70 * this.#shoulder, front, faceRight: -this.#shoulder, faceFront: 0 };
  }

  #attackMove(target: { readonly left: number }): boolean {
    const { right, back } = FORMATION[this.#index] ?? FORMATION[0];
    const targetX = target.left + 45;
    // The whole formation stays within the field, even when the target is at the edge.
    const center = keepWithinField(targetX, FORMATION_REACH);
    // Every shot sends it to the other side of its place. Neighbors dart in opposite directions.
    const isAside = (LivingDrone.MAX_AMMO - this.ammo) % 2 === 1;
    const dart = isAside ? (this.#index % 2 === 0 ? 1 : -1) : 0;
    const x = center + (right + dart * DART.right + this.#wave(0.11) * 12) * this.#orientation;
    const goalY = FIELD_HEIGHT / 2 + (back + dart * DART.back) * this.#orientation;
    this.#steer(x, goalY + this.#wave(0.083) * 10 * this.#orientation, ACCELERATION, 0);
    const targetY = this.#orientation === 1 ? 60 : FIELD_HEIGHT - 60;
    const aimX = targetX - this.#x;
    const aimY = targetY - this.#y;
    if (!this.#hasArrived) {
      this.#turnTo(this.#speedX, this.#speedY);
      // Only the height counts, because a moving target drags the formation along forever.
      this.#hasArrived = Math.abs(this.#y - goalY) < 25;
      return false;
    }
    this.#turnTo(aimX, aimY);
    if (this.#shotDelay === null) return false;
    this.#shotDelay -= 1;
    if (this.#shotDelay > 0) return false;
    this.#shotDelay = null;
    this.ammo -= 1;
    if (this.ammo === 0) this.#phase = 'returning';
    const distance = Math.hypot(aimX, aimY);
    this.#speedX -= (aimX / distance) * RECOIL;
    this.#speedY -= (aimY / distance) * RECOIL;
    return true;
  }

  /** Each drone sways in its own rhythm. */
  #wave(frequency: number): number {
    return Math.sin(this.#age * frequency * (1 + this.#index * 0.13) + this.#index * 1.9);
  }

  /** Slows down near the goal. Returns the distance that is left. */
  #steer(x: number, y: number, acceleration: number, goalStep: number): number {
    const offsetX = x - this.#x;
    const offsetY = y - this.#y;
    const distance = Math.hypot(offsetX, offsetY);
    const scale = distance > 0 ? Math.min(MAX_SPEED, distance * 0.14) / distance : 0;
    const changeX = offsetX * scale + goalStep - this.#speedX;
    const changeY = offsetY * scale - this.#speedY;
    const limit = Math.min(1, acceleration / (Math.hypot(changeX, changeY) || 1));
    this.#speedX += changeX * limit;
    this.#speedY += changeY * limit;
    this.#place(this.#x + this.#speedX, this.#y + this.#speedY);
    return Math.hypot(x - this.#x, y - this.#y);
  }

  #turnTo(x: number, y: number): void {
    const difference = Math.atan2(x, -y) - this.angle;
    let shortest = Math.atan2(Math.sin(difference), Math.cos(difference));
    // Always clockwise for half a turn. Otherwise rounding would decide, differently on each screen.
    if (shortest < 1e-6 - Math.PI) shortest = Math.PI;
    this.angle += Math.min(Math.max(shortest, -TURN_SPEED), TURN_SPEED);
  }
}
