import { FIELD_HEIGHT, FIELD_WIDTH, fitScale } from '../game/field.ts';

/** Keeps the field as large as its area and the window allow. */
export function fitField(field: HTMLElement): void {
  const area = field.parentElement;
  if (!area) throw new Error('The field needs a parent element');
  const fit = (): void => {
    const scale = fitScale(area.clientWidth, window.innerHeight);
    const left = (area.clientWidth - FIELD_WIDTH * scale) / 2;
    field.style.transform = `translateX(${left}px) scale(${scale})`;
    area.style.height = `${FIELD_HEIGHT * scale}px`;
  };
  window.addEventListener('resize', fit);
  fit();
}
