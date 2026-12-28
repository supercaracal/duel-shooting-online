import { runClock } from './clock.ts';
import { startLocalGame } from './local-game.ts';

const clock = document.querySelector<HTMLElement>('#clock');
if (!clock) throw new Error('#clock is missing');
runClock(clock);
startLocalGame('demo');
