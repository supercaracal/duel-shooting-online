import { type Replay, type Side, type Turn, TurnDuel } from '../game/replay.ts';
import type { Ship, ShipEventListener } from '../game/ship.ts';
import { FieldView } from './field-view.ts';
import { fitField } from './fit-field.ts';
import { TICK_MSEC, runLoop } from './loop.ts';
import { loadSounds } from './sound.ts';

/** Reasons can change several times a second, which is too fast to read. In real time. */
const REASON_MSEC = 1500;

function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing`);
  return element;
}

/** Shows who flies a ship and what they are thinking. */
class Commentary {
  readonly #score = document.createElement('p');
  readonly #reason = document.createElement('p');
  #shownAt = -Infinity;

  constructor(root: HTMLElement, { name, color }: Side) {
    const heading = document.createElement('h2');
    heading.textContent = `${name} (${color})`;
    root.append(heading, this.#score, this.#reason);
  }

  render(ship: Ship, turn: Turn | undefined): void {
    this.#score.textContent = `HP ${ship.hitPoint}`;
    const now = performance.now();
    if (!turn || now - this.#shownAt < REASON_MSEC) return;
    this.#shownAt = now;
    this.#reason.textContent = `${turn.reason} (${(turn.msec / 1000).toFixed(1)}s)`;
  }
}

const speed = find<HTMLSelectElement>('#speed');

function play(replay: Replay): void {
  const field = find('#field');
  fitField(field);
  const playSound = loadSounds();
  const onShipEvent: ShipEventListener = (source, event) => {
    if (!source.isEnemy) playSound(event.type);
    if (event.type === 'avoid') view.showAfterimages(source, event.fromLeft, event.toLeft);
  };
  const game = new TurnDuel(replay, onShipEvent);
  const { ship, enemy } = game.duel;
  const view = new FieldView(field, ship, enemy);
  const commentaries = {
    ship: new Commentary(find('#ship'), replay.ship),
    enemy: new Commentary(find('#enemy'), replay.enemy),
  };

  let due = 0;
  const loop = runLoop(
    () => {
      // In slow motion, only some of the ticks move the game.
      due += Number(speed.value);
      if (due < 1) return;
      due -= 1;
      const turn = replay.turns[game.turnIndex];
      if (turn && !game.duel.outcome) game.tick(turn);
    },
    () => {
      const msec = game.ticks * TICK_MSEC;
      const turn = replay.turns[game.turnIndex];
      view.render(game.ticks, Math.floor(msec / 1000));
      commentaries.ship.render(ship, turn?.ship);
      commentaries.enemy.render(enemy, turn?.enemy);
      if (turn && !game.duel.outcome) return;
      const result = game.judge();
      const winner = result === 'win' ? replay.ship : replay.enemy;
      find('#result').textContent = result === 'draw' ? 'Draw' : `Winner: ${winner.name} (${winner.color})`;
      loop.stop();
    },
  );
}

/** The files are named after the time they were saved. The newest one comes first. */
const files = Object.entries(import.meta.glob<Replay>('../../replays/*.json', { import: 'default' }))
  .map(([path, load]) => ({ name: path.replace(/^.*\/|\.json$/g, ''), load }))
  .sort((a, b) => b.name.localeCompare(a.name));
const params = new URLSearchParams(location.search);
const wanted = params.get('name');
const selected = files.find(({ name }) => name === wanted) ?? files[0];

const select = find<HTMLSelectElement>('#replays');
select.append(...files.map(({ name }) => new Option(name, name, false, name === selected?.name)));
select.addEventListener('change', () => {
  location.search = new URLSearchParams({ name: select.value, speed: speed.value }).toString();
});

const wantedSpeed = params.get('speed');
if ([...speed.options].some(({ value }) => value === wantedSpeed)) speed.value = wantedSpeed ?? '';

if (selected) play(await selected.load());
else find('#result').textContent = 'No replays yet. Run npm run arena first.';
