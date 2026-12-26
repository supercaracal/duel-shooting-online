import { Barrier } from '../game/barrier.ts';
import type { Bullet } from '../game/bullet.ts';
import type { Outcome } from '../game/duel.ts';
import { type CircleFunnel, SliderFunnel } from '../game/funnel.ts';
import { NavyShip, RedShip, type Ship, WhiteShip } from '../game/ship.ts';
import {
  type ShipElement,
  createAfterimage,
  createBackground,
  createBarrier,
  createBullet,
  createForkMe,
  createFunnel,
  createGauge,
  createOpening,
  createOutcome,
  createShip,
  createTime,
  place,
} from './sprites.ts';

const AFTERIMAGE_MSEC = 300;
const GAUGE_WIDTH = 20;
const NAVY_GLOWS = ['#ff0000', '#ff6600', '#ffff00', '#00ff00', '#00ffff', '#0000ff', '#990099'];
/** Each glow of the navy ship grows from 21px to 51px, one pixel per tick. */
const NAVY_GLOW_TICKS = 31;

function randomDarkColor(): string {
  const part = () => Math.floor(Math.random() * 100);
  return `rgb(${part()} ${part()} ${part()})`;
}

/** Keeps one element per object, for things that come and go during a duel. */
class ElementPool<T extends { top: number; left: number }> {
  readonly #field: HTMLElement;
  readonly #create: (item: T) => HTMLElement;
  #elements = new Map<T, HTMLElement>();

  constructor(field: HTMLElement, create: (item: T) => HTMLElement) {
    this.#field = field;
    this.#create = create;
  }

  render(items: readonly T[]): void {
    const next = new Map<T, HTMLElement>();
    for (const item of items) {
      let element = this.#elements.get(item);
      if (!element) {
        element = this.#create(item);
        this.#field.append(element);
      }
      this.#elements.delete(item);
      place(element, item.top, item.left);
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
  readonly #funnels: ElementPool<SliderFunnel | CircleFunnel>;
  readonly #gauge: HTMLElement;
  readonly #barrier = createBarrier();
  readonly #defences: HTMLElement[] = [];

  constructor(field: HTMLElement, ship: Ship) {
    this.#ship = ship;
    this.#element = createShip(ship);
    field.append(this.#element.root);
    this.#bullets = new ElementPool(field, createBullet);
    this.#funnels = new ElementPool(field, (funnel) =>
      createFunnel(funnel instanceof SliderFunnel ? 'slider' : 'circle', ship.isEnemy),
    );
    this.#gauge = createGauge(ship instanceof RedShip ? '#99ff00' : '#ff0099');
    if (!(ship instanceof NavyShip)) field.append(this.#gauge);
    if (ship instanceof RedShip) {
      this.#defences = ship.defences.map(() => createFunnel('defence', ship.isEnemy));
      field.append(this.#barrier, ...this.#defences);
    }
    this.render(0);
  }

  render(ticks: number): void {
    const ship = this.#ship;
    place(this.#element.root, ship.top, ship.left);
    this.#element.setHitPoint(ship.hitPoint);
    this.#bullets.render(ship.bullets);
    if (ship instanceof WhiteShip) {
      this.#funnels.render(ship.funnels);
      this.#renderGauge(ship.megaCannonCooldown / WhiteShip.MEGA_CANNON_COOLDOWN);
    } else if (ship instanceof RedShip) {
      this.#funnels.render(ship.funnels);
      this.#renderGauge(ship.barrier.cooldown / Barrier.COOLDOWN);
      this.#renderBarrier(ship);
      this.#renderDefences(ship);
    } else if (ticks > 0) {
      this.#renderNavyGlow(ticks - 1);
    }
  }

  #renderGauge(ratio: number): void {
    const { top, left, isEnemy } = this.#ship;
    place(this.#gauge, top + (isEnemy ? 42 : 12), left + 35);
    this.#gauge.style.width = `${Math.floor(GAUGE_WIDTH * ratio)}px`;
  }

  #renderBarrier({ barrier, top, left, isEnemy }: RedShip): void {
    this.#barrier.hidden = !barrier.isActive;
    if (!barrier.isActive) return;
    const thinned = (Barrier.FULL_HEIGHT - barrier.height) / 2;
    place(this.#barrier, top + (isEnemy ? 65 : -25) + thinned, left - 5);
    this.#barrier.style.height = `${barrier.height}px`;
    this.#barrier.style.backgroundColor = randomDarkColor();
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

/** Draws a duel with plain elements inside the field, in field coordinates. */
export class FieldView {
  readonly #field: HTMLElement;
  readonly #ships: readonly ShipView[];
  readonly #time = createTime();
  readonly #opening = createOpening();

  constructor(field: HTMLElement, ship: Ship, enemy: Ship) {
    this.#field = field;
    field.append(createBackground(), this.#time, this.#opening.root);
    this.#ships = [new ShipView(field, ship), new ShipView(field, enemy)];
  }

  hideOpening(): void {
    this.#opening.hide();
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
}
