import { expect, it } from 'vitest';
import { AimedBullet, BezierBullet, type Bullet, LinearBullet } from './bullet.ts';

const start = { top: 60, left: 100 };

it.each<[string, () => Bullet]>([
  ['linear', () => new LinearBullet(60, 100, true)],
  ['fast linear', () => new LinearBullet(60, 100, true, 15)],
  ['aimed', () => new AimedBullet(start, 500, true)],
  ['Bezier', () => new BezierBullet(start, { top: 390, left: 500 }, true)],
])('tells where a %s bullet will be, from any point on its way', (_, create) => {
  const target = { left: 0, receive: () => false };
  for (const from of [0, 7]) {
    const bullet = create();
    for (let i = 0; i < from; i += 1) bullet.move(target);
    const expected = Array.from({ length: 20 }, (_, i) => bullet.positionAfter(i));
    for (const { top, left } of expected) {
      expect(bullet.top).toBeCloseTo(top);
      expect(bullet.left).toBeCloseTo(left);
      bullet.move(target);
    }
  }
});
