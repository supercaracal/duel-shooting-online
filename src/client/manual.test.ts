// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { COLORS } from '../game/ship.ts';
import { drawManualShips } from './manual.ts';

it('draws every ship in the manual', () => {
  document.body.innerHTML = `<aside id="manual">${readFileSync('src/client/manual.html', 'utf8')}</aside>`;
  drawManualShips();
  const drawn = [...document.querySelectorAll<HTMLElement>('[data-ship]')]
    .filter((section) => section.querySelector('.ship')?.childElementCount === 1)
    .map((section) => section.dataset.ship);
  expect(drawn.toSorted()).toEqual(COLORS.toSorted());
});
