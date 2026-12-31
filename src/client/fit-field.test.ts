// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { fitField } from './fit-field.ts';

const AREA_LEFT = 16;
const MANUAL_WIDTH = 392;

/** Returns how far the field and the footer are from the left edge of their area. */
function layOut(pageWidth: number, windowHeight: number): { field: number; footer: number } {
  const area = document.createElement('div');
  const field = document.createElement('div');
  const footer = document.createElement('div');
  area.append(field);
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(pageWidth);
  vi.spyOn(area, 'clientWidth', 'get').mockReturnValue(pageWidth - AREA_LEFT - MANUAL_WIDTH);
  vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(AREA_LEFT, 0, 0, 0));
  vi.stubGlobal('innerHeight', windowHeight);
  fitField(field, new AbortController().signal, footer);
  return {
    field: Number(/translateX\((.+?)px\)/.exec(field.style.transform)?.[1]),
    footer: Number.parseFloat(footer.style.marginLeft),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('centers the field on the page when there is enough room', () => {
  // The field is 1552px wide.
  expect(layOut(3000, 960)).toEqual({ field: 724 - AREA_LEFT, footer: 724 - AREA_LEFT });
});

it('moves the field to the left only as far as the manual requires', () => {
  // The area is 1592px wide, which leaves 40px.
  expect(layOut(2000, 960)).toEqual({ field: 40, footer: 40 });
});

it('fills the area when the window is narrow', () => {
  expect(layOut(1184, 960)).toEqual({ field: 0, footer: 0 });
});
