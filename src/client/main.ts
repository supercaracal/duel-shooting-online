import { FIELD_HEIGHT, FIELD_WIDTH, fitScale } from '../game/field.ts';

const field = document.querySelector<HTMLElement>('#field');
if (!field) throw new Error('#field is missing');

field.style.width = `${FIELD_WIDTH}px`;
field.style.height = `${FIELD_HEIGHT}px`;

const resize = (): void => {
  field.style.transform = `scale(${fitScale(window.innerWidth, window.innerHeight)})`;
};

window.addEventListener('resize', resize);
resize();
