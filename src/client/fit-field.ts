import { FIELD_HEIGHT, FIELD_WIDTH, fitScale } from '../game/field.ts';

/**
 * Keeps the field as large as its area and the window allow while leaving room for the footer.
 * The field is in the center of the page, or as close to it as its area allows.
 * Once the signal is aborted, the field no longer follows the size of the window.
 */
export function fitField(field: HTMLElement, signal: AbortSignal, footer?: HTMLElement): void {
  const area = field.parentElement;
  if (!area) throw new Error('The field needs a parent element');
  Object.assign(field.style, {
    position: 'relative',
    // Confines the layers to the field, so that nothing covers the rest of the page.
    isolation: 'isolate',
    // Bullets fly past the bottom edge before they disappear, which would make the page scroll.
    overflow: 'clip',
    // The coordinates inside the field never change. The whole field is scaled instead.
    width: `${FIELD_WIDTH}px`,
    height: `${FIELD_HEIGHT}px`,
    transformOrigin: '0 0',
    touchAction: 'none',
    userSelect: 'none',
  });
  const resize = (): void => {
    const scale = fitScale(area.clientWidth, window.innerHeight - (footer?.offsetHeight ?? 0));
    const width = FIELD_WIDTH * scale;
    const centered =
      (document.documentElement.clientWidth - width) / 2 - area.getBoundingClientRect().left;
    const left = Math.max(0, Math.min(centered, area.clientWidth - width));
    field.style.transform = `translateX(${left}px) scale(${scale})`;
    area.style.height = `${FIELD_HEIGHT * scale}px`;
    if (footer) footer.style.marginLeft = `${left}px`;
  };
  window.addEventListener('resize', resize, { signal });
  resize();
}
