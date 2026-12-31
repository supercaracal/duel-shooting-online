import { Barrier, DoubleBarrier } from '../game/barrier.ts';
import type { Bullet } from '../game/bullet.ts';
import type { Outcome } from '../game/duel.ts';
import { type CircleDrone, SliderDrone } from '../game/drone.ts';
import type { LivingDrone } from '../game/living-drone.ts';
import type { Rating } from '../game/rating.ts';
import { NavyShip, OliveShip, RedShip, type Ship, WhiteShip } from '../game/ship.ts';
import {
  type ShipElement,
  createAfterimage,
  createBackground,
  createBarrier,
  createBullet,
  createForkMe,
  createDrone,
  createGauge,
  createOutcome,
  createRating,
  createShip,
  createTime,
  place,
} from './sprites.ts';

const AFTERIMAGE_MSEC = 300;
/** Hits during a flash do not start another, so that a volley does not flicker too fast. */
const FLASH_MSEC = 200;
const GAUGE_WIDTH = 20;
/** Of the drones of the red ship while they reload. */
const RELOADING_OPACITY = 0.35;
const NAVY_GLOWS = ['#ff0000', '#ff6600', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#990099'];
/** Each glow of the navy ship grows from 21px to 51px, one pixel per tick. */
const NAVY_GLOW_TICKS = 31;

function randomDarkColor(): string {
  const part = () => Math.floor(Math.random() * 100);
  return `rgb(${part()} ${part()} ${part()})`;
}

/** Keeps one element for each object that comes and goes during a duel. */
class ElementPool<T extends { top: number; left: number; angle?: number }> {
  readonly #field: HTMLElement;
  readonly #create: (item: T) => HTMLElement;
  #elements = new Map<T, HTMLElement>();

  constructor(field: HTMLElement, create: (item: T) => HTMLElement) {
    this.#field = field;
    this.#create = create;
  }

  render(items: readonly T[], opacity = 1): void {
    const next = new Map<T, HTMLElement>();
    for (const item of items) {
      let element = this.#elements.get(item);
      if (!element) {
        element = this.#create(item);
        this.#field.append(element);
      }
      this.#elements.delete(item);
      place(element, item.top, item.left);
      if (item.angle !== undefined) element.style.transform = `rotate(${item.angle}rad)`;
      element.style.opacity = `${opacity}`;
      next.set(item, element);
    }
    for (const element of this.#elements.values()) element.remove();
    this.#elements = next;
  }
}

class ShipView {
  readonly #ship: Ship;
  readonly #element: ShipElement;
  readonly #bullets: ElementPool<Bullet>;
  readonly #drones: ElementPool<SliderDrone | CircleDrone>;
  readonly #gauge: HTMLElement;
  /** Only for the olive ship, which has two gauges. */
  readonly #burstGauge = createGauge('#ff0099');
  readonly #barrier = createBarrier();
  readonly #outerBarrier = createBarrier();
  readonly #defences: HTMLElement[] = [];
  readonly #livingDrones = new Map<LivingDrone, HTMLElement>();
  #hitPoint: number;
  #flash: Animation | null = null;

  constructor(field: HTMLElement, ship: Ship) {
    this.#ship = ship;
    this.#hitPoint = ship.hitPoint;
    this.#element = createShip(ship);
    field.append(this.#element.root);
    this.#bullets = new ElementPool(field, (bullet) => createBullet(bullet, ship.color));
    this.#drones = new ElementPool(field, (drone) =>
      drone instanceof SliderDrone
        ? createDrone('slider', ship.isEnemy)
        : // Rotated as a whole, so that the barrel always starts upwards.
          createDrone('circle', false),
    );
    this.#gauge = createGauge(ship instanceof WhiteShip ? '#ff0099' : '#99ff00');
    if (!(ship instanceof NavyShip)) field.append(this.#gauge);
    if (ship instanceof RedShip) {
      this.#defences = ship.defences.map(() => createDrone('defence', ship.isEnemy));
      field.append(this.#barrier, ...this.#defences);
    }
    if (ship instanceof OliveShip) {
      field.append(this.#barrier, this.#outerBarrier, this.#burstGauge);
      for (const drone of ship.drones) {
        // Rotated as a whole, so that the barrel always starts upwards.
        const element = createDrone('living', false);
        this.#livingDrones.set(drone, element);
        field.append(element);
      }
    }
    this.render(0);
  }

  render(ticks: number): void {
    const ship = this.#ship;
    place(this.#element.root, ship.top, ship.left);
    this.#element.setHitPoint(ship.hitPoint);
    if (ship.hitPoint < this.#hitPoint) this.#flashShip();
    this.#hitPoint = ship.hitPoint;
    this.#bullets.render(ship.bullets);
    if (ship instanceof WhiteShip) {
      this.#drones.render(ship.drones);
      this.#renderGauge(ship.heavyCannonCooldown / WhiteShip.HEAVY_CANNON_COOLDOWN);
    } else if (ship instanceof RedShip) {
      this.#drones.render(ship.drones, ship.droneAmmo === 0 ? RELOADING_OPACITY : 1);
      this.#renderGauge(1 - ship.barrier.height / Barrier.FULL_HEIGHT);
      this.#renderBarrier(ship);
      this.#renderDefences(ship);
    } else if (ship instanceof OliveShip) {
      this.#renderGauge(1 - ship.barrier.strength / DoubleBarrier.FULL_STRENGTH);
      this.#renderGauge(ship.burstCooldown / OliveShip.BURST_COOLDOWN, this.#burstGauge, 9);
      this.#renderDoubleBarrier(ship);
      for (const [drone, element] of this.#livingDrones) {
        element.hidden = !drone.isVisible;
        place(element, drone.top, drone.left);
        element.style.transform = `rotate(${drone.angle}rad)`;
      }
    } else if (ticks > 0) {
      this.#renderNavyGlow(ticks - 1);
    }
  }

  /** Fades instead of getting brighter, because the white ship could not get any brighter. */
  #flashShip(): void {
    if (this.#flash?.playState === 'running') return;
    this.#flash = this.#element.root.animate({ opacity: [0.3, 1] }, FLASH_MSEC);
  }

  #renderGauge(ratio: number, gauge = this.#gauge, offset = 0): void {
    const { top, left, isEnemy } = this.#ship;
    place(gauge, top + (isEnemy ? 42 + offset : 12 - offset), left + 35);
    gauge.style.width = `${Math.floor(GAUGE_WIDTH * ratio)}px`;
  }

  #renderBarrier({ barrier }: RedShip): void {
    this.#renderLayer(this.#barrier, barrier.isActive ? barrier.height : 0, 0);
  }

  #renderDoubleBarrier({ barrier }: OliveShip): void {
    const [inner, outer] = barrier.isActive ? barrier.layerHeights : [0, 0];
    this.#renderLayer(this.#barrier, inner, 0);
    this.#renderLayer(this.#outerBarrier, outer, DoubleBarrier.LAYER_GAP);
  }

  /** The gap is the distance from where the barrier of the red ship is. */
  #renderLayer(element: HTMLElement, height: number, gap: number): void {
    element.hidden = height <= 0;
    if (height <= 0) return;
    const { top, left, isEnemy } = this.#ship;
    const thinned = (Barrier.FULL_HEIGHT - height) / 2;
    place(element, top + (isEnemy ? 65 + gap : -25 - gap) + thinned, left - 5);
    element.style.height = `${height}px`;
    element.style.backgroundColor = randomDarkColor();
  }

  #renderDefences({ defences, top, left, isEnemy }: RedShip): void {
    defences.forEach(({ side, angle }, index) => {
      const element = this.#defences[index];
      if (!element) return;
      place(element, top + (isEnemy ? 60 : -30), left + (side === 'left' ? -40 : 100));
      element.style.transform = `rotate(${angle}deg)`;
    });
  }

  #renderNavyGlow(ticks: number): void {
    const size = 21 + (ticks % NAVY_GLOW_TICKS);
    const color = NAVY_GLOWS[Math.floor(ticks / NAVY_GLOW_TICKS) % NAVY_GLOWS.length];
    if (color) this.#element.setGlow(size, color);
  }
}

/** Draws a duel with plain DOM elements inside the field, in field coordinates. */
export class FieldView {
  readonly #field: HTMLElement;
  readonly #ships: readonly ShipView[];
  readonly #time = createTime();

  constructor(field: HTMLElement, ship: Ship, enemy: Ship) {
    this.#field = field;
    field.append(createBackground(), this.#time);
    this.#ships = [new ShipView(field, ship), new ShipView(field, enemy)];
  }

  render(ticks: number, seconds: number): void {
    for (const ship of this.#ships) ship.render(ticks);
    this.#time.textContent = String(seconds);
  }

  /** Leaves fading copies of the ship behind when it jumps. */
  showAfterimages(ship: Ship, fromLeft: number, toLeft: number): void {
    const step = (toLeft - fromLeft) / 3;
    for (const left of [fromLeft, fromLeft + step, fromLeft + step * 2]) {
      const element = createAfterimage(ship);
      place(element, ship.top, left);
      this.#field.append(element);
      setTimeout(() => element.remove(), AFTERIMAGE_MSEC);
    }
  }

  showOutcome(outcome: Outcome): void {
    this.#field.append(createOutcome(outcome));
    if (outcome === 'win') this.#field.append(createForkMe());
  }

  showRating(rating: Rating): void {
    this.#field.append(createRating(rating));
  }
}
