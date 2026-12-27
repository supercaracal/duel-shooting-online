import { Barrier } from '../game/barrier.ts';
import { BezierBullet, type Bullet, HomingBullet } from '../game/bullet.ts';
import type { Outcome } from '../game/duel.ts';
import { FIELD_HEIGHT, FIELD_WIDTH } from '../game/field.ts';
import { SHIP_HEIGHT, SHIP_WIDTH, type Ship, type ShipColor } from '../game/ship.ts';

type Style = Partial<CSSStyleDeclaration>;

const px = (value: number): string => `${value}px`;

function createDiv(style: Style, ...children: (HTMLElement | string)[]): HTMLElement {
  const element = document.createElement('div');
  Object.assign(element.style, style);
  element.append(...children);
  return element;
}

export function place(element: HTMLElement, top: number, left: number): void {
  Object.assign(element.style, { top: px(top), left: px(left) });
}

export function createBackground(): HTMLElement {
  return createDiv({
    position: 'absolute',
    zIndex: '0',
    boxSizing: 'border-box',
    width: px(FIELD_WIDTH),
    height: px(FIELD_HEIGHT),
    backgroundColor: '#585858',
    borderRight: 'solid 1px #b8b8b8',
    borderBottom: 'solid 1px #b8b8b8',
  });
}

const SHIP_COLORS: Readonly<Record<ShipColor, string>> = {
  white: '#ffffff',
  red: '#ff5555',
  navy: '#0f0f3f',
};

export interface ShipElement {
  root: HTMLElement;
  setHitPoint(hitPoint: number): void;
  setGlow(size: number, color: string): void;
}

export function createShip({ color: shipColor, isEnemy, hitPoint }: Ship): ShipElement {
  const color = SHIP_COLORS[shipColor];
  const common: Style = { height: px(SHIP_HEIGHT / 2), backgroundColor: color, borderRadius: '6px' };
  const body = createDiv(
    {
      ...common,
      width: px(SHIP_WIDTH),
      textAlign: 'center',
      fontWeight: '800',
      fontSize: '20px',
    },
    String(hitPoint),
  );
  const nose = createDiv({
    ...common,
    width: px(SHIP_WIDTH / 3),
    marginLeft: px(SHIP_WIDTH / 3),
  });
  const root = createDiv(
    {
      position: 'absolute',
      zIndex: '10',
      width: px(SHIP_WIDTH),
      height: px(SHIP_HEIGHT),
      color: shipColor === 'navy' ? '#ffffff' : '#000000',
    },
    ...(isEnemy ? [body, nose] : [nose, body]),
  );
  const setGlow = (size: number, glowColor: string): void => {
    for (const part of [body, nose]) part.style.boxShadow = `0 0 ${size}px ${glowColor}`;
  };
  setGlow(isEnemy ? 30 : 10, color);
  return {
    root,
    setHitPoint: (value) => {
      body.textContent = String(value);
    },
    setGlow,
  };
}

export function createAfterimage(ship: Ship): HTMLElement {
  const { root } = createShip(ship);
  root.style.opacity = '0.2';
  return root;
}

function bulletColor(bullet: Bullet): string {
  if (bullet instanceof HomingBullet) return '#ff55ff';
  if (bullet instanceof BezierBullet) return '#ffff33';
  return '#55ff55';
}

export function createBullet(bullet: Bullet): HTMLElement {
  const color = bulletColor(bullet);
  const core = createDiv({
    width: '20px',
    height: '20px',
    margin: '5px',
    backgroundColor: color,
    borderRadius: '20px',
    boxShadow: `0 0 10px ${color}`,
  });
  return createDiv({ position: 'absolute', zIndex: '6', width: '30px', height: '30px' }, core);
}

export function createFunnel(kind: 'slider' | 'circle' | 'defence', isEnemy: boolean): HTMLElement {
  const color = kind === 'slider' ? '#9999ff' : '#ff9900';
  const common: Style = { backgroundColor: color, boxShadow: `0 0 10px ${color}` };
  const barrel = createDiv({
    ...common,
    width: '6px',
    height: '20px',
    marginLeft: '12px',
    borderRadius: '2px',
  });
  const base = createDiv({
    ...common,
    width: '20px',
    height: '10px',
    margin: '0 5px',
    borderRadius: '20px',
  });
  return createDiv(
    { position: 'absolute', zIndex: '4', width: '30px', height: '30px' },
    ...(isEnemy ? [base, barrel] : [barrel, base]),
  );
}

/** Shows how much of a cooldown is left. */
export function createGauge(color: string): HTMLElement {
  return createDiv({
    position: 'absolute',
    zIndex: '11',
    height: '6px',
    backgroundColor: color,
    borderRadius: '1px',
    boxShadow: `0 0 1px ${color}`,
  });
}

export function createBarrier(): HTMLElement {
  return createDiv({
    position: 'absolute',
    zIndex: '11',
    width: '100px',
    height: px(Barrier.FULL_HEIGHT),
    borderRadius: '10px',
    boxShadow: '0 0 10px #ffffff',
    opacity: '0.5',
  });
}

export function createTime(): HTMLElement {
  return createDiv(
    {
      position: 'absolute',
      zIndex: '20',
      top: '2px',
      left: px(FIELD_WIDTH - 110),
      width: '100px',
      height: '30px',
      textAlign: 'right',
      fontSize: '20px',
      fontWeight: '800',
      color: '#ffffff',
    },
    '0',
  );
}

const CENTERED: Style = {
  position: 'absolute',
  top: '50%',
  left: '50%',
  whiteSpace: 'nowrap',
  translate: '-50% -50%',
};

/** Covers the whole field. */
function createCurtain(zIndex: string, ...children: HTMLElement[]): HTMLElement {
  return createDiv(
    {
      position: 'absolute',
      zIndex,
      width: px(FIELD_WIDTH),
      height: px(FIELD_HEIGHT),
      backgroundColor: '#111111',
    },
    ...children,
  );
}

export interface Opening {
  root: HTMLElement;
  hide(): void;
}

/** A curtain on which the title fades in. */
export function createOpening(): Opening {
  const title = createDiv({ ...CENTERED, fontSize: '36px', color: '#ffffff' }, 'Duel Shooting');
  title.animate({ opacity: [0, 1] }, 1300);
  const root = createCurtain('100', title);
  return {
    root,
    hide: () => {
      title.remove();
      const fading = root.animate({ opacity: [1, 0] }, { duration: 350, fill: 'forwards' });
      fading.addEventListener('finish', () => root.remove());
    },
  };
}

/** A curtain that darkens the field, including the outcome and the link above the opening. */
export function createBlackout(onDark: () => void): HTMLElement {
  const root = createCurtain('103');
  const darkening = root.animate({ opacity: [0, 1] }, 1000);
  darkening.addEventListener('finish', onDark);
  return root;
}

/** A line of text below the center of the field, visible even over the opening. */
export function createMessage(text: string, color: string): HTMLElement {
  return createDiv(
    {
      ...CENTERED,
      zIndex: '101',
      marginTop: '100px',
      fontSize: '20px',
      fontWeight: '800',
      color,
    },
    text,
  );
}

export function createOutcome(outcome: Outcome): HTMLElement {
  return outcome === 'win'
    ? createMessage('You win.', '#9999ff')
    : createMessage('You lose.', '#ff9999');
}

export function createForkMe(): HTMLElement {
  const link = document.createElement('a');
  link.href = 'https://github.com/supercaracal/duel-shooting-online';
  link.textContent = 'Fork me on GitHub';
  Object.assign(link.style, {
    position: 'absolute',
    zIndex: '102',
    top: '4px',
    left: '8px',
    fontSize: '14px',
    color: '#ffffff',
  });
  return link;
}

/** Holds chat messages above everything else and clips them at the edges of the field. */
export function createChatLayer(): HTMLElement {
  return createDiv({
    position: 'absolute',
    zIndex: '1000',
    inset: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
  });
}

/** The text comes from other players, so it must never be treated as HTML. */
export function createChatMessage(text: string): HTMLElement {
  return createDiv(
    {
      position: 'absolute',
      left: '0',
      fontSize: px(8 + Math.floor(Math.random() * 100)),
      fontWeight: 'bolder',
      whiteSpace: 'nowrap',
      color: `hsl(${Math.floor(Math.random() * 360)} 100% 75%)`,
    },
    text,
  );
}
