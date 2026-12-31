// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ShipColor } from '../game/ship.ts';
import { chooseShip } from './ship-choice.ts';

let field: HTMLElement;
let controller: AbortController;
const onCancel = vi.fn();
const onChoose = vi.fn<(color: ShipColor) => void>();

beforeEach(() => {
  onChoose.mockClear();
  field = document.createElement('div');
  document.body.replaceChildren(field);
  controller = new AbortController();
  chooseShip(field, { onChoose, onCancel }, controller.signal);
});

afterEach(() => controller.abort());

const press = (key: string) =>
  document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));

it('reports the clicked ship and goes away', () => {
  const buttons = [...field.querySelectorAll('button')];
  buttons.find(({ textContent }) => textContent.includes('Olive Green'))?.click();
  expect(onChoose.mock.calls).toEqual([['olive']]);
  expect(field.childElementCount).toBe(0);
});

it('opens the manual of the ship that has the focus', () => {
  const manual = document.createElement('aside');
  manual.id = 'manual';
  manual.innerHTML = '<details data-ship="white"></details><details data-ship="red"></details>';
  document.body.append(manual);
  press('ArrowRight');
  expect(manual.querySelector('[open]')?.getAttribute('data-ship')).toBe('red');
});

it('moves the focus with the arrow keys and wraps around', () => {
  expect(document.activeElement?.textContent).toContain('Snow White');
  press('ArrowRight');
  expect(document.activeElement?.textContent).toContain('Rose Red');
  press('ArrowLeft');
  press('ArrowLeft');
  expect(document.activeElement?.textContent).toContain('Olive Green');
});
