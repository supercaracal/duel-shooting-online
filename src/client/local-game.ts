import { DefensiveRedAI, createAI } from '../game/ai.ts';
import { Duel, pickShipColors } from '../game/duel.ts';
import { type ShipColor, type ShipEventListener, createShip } from '../game/ship.ts';
import { FieldView } from './field-view.ts';
import { fitField } from './fit-field.ts';
import { PlayerInput } from './input.ts';
import { TICK_MSEC, runLoop } from './loop.ts';
import { showManual } from './manual.ts';
import { chooseShip } from './ship-choice.ts';
import { loadSounds } from './sound.ts';
import { createBlackout, createOpening } from './sprites.ts';

const OPENING_MSEC = 3000;
/** How long the demo shows the outcome before it moves on to the next duel. */
const OUTCOME_MSEC = 5000;

type Mode = 'demo' | 'offline' | 'training';

/**
 * Starts a duel against an AI, or an endless series of duels between two AIs in the demo.
 * In the training mode, the player chooses a ship first, and the enemy only defends itself.
 */
export function startLocalGame(mode: Mode): void {
  const field = document.querySelector<HTMLElement>('#field');
  if (!field) throw new Error('#field is missing');
  fitField(field);
  const playSound = loadSounds();
  if (mode === 'training') {
    chooseShip(field, (ship) => playDuel(field, playSound, { mode, colors: { ship, enemy: 'red' } }));
    return;
  }
  const isDemo = mode === 'demo';
  const pickColors = () => ({ ...pickShipColors(Math.random, { isDemo }), ...requestedColors() });
  if (!isDemo) {
    playDuel(field, playSound, { mode, colors: pickColors() });
    return;
  }

  const initialChildren = [...field.children];
  const playNext = (): void => {
    // Reloading the page instead would mute the demo until the next click.
    field.replaceChildren(...initialChildren);
    playDuel(field, playSound, {
      mode,
      colors: pickColors(),
      onEnd: () => {
        setTimeout(() => field.append(createBlackout(playNext)), OUTCOME_MSEC);
      },
    });
  };
  playNext();
}

/** For development only: offline.html?ship=olive&enemy=red chooses the ships. */
function requestedColors(): { ship?: ShipColor; enemy?: ShipColor } {
  if (!import.meta.env.DEV) return {};
  const query = new URLSearchParams(location.search);
  const find = (name: string) =>
    (['white', 'red', 'navy', 'olive'] as const).find((color) => color === query.get(name));
  const ship = find('ship');
  const enemy = find('enemy');
  return { ...(ship && { ship }), ...(enemy && { enemy }) };
}

function playDuel(
  field: HTMLElement,
  playSound: ReturnType<typeof loadSounds>,
  {
    mode,
    colors,
    onEnd,
  }: { mode: Mode; colors: { ship: ShipColor; enemy: ShipColor }; onEnd?: () => void },
): void {
  const opening = createOpening();
  field.append(opening.root);
  const onShipEvent: ShipEventListener = (source, event) => {
    if (!source.isEnemy) playSound(event.type);
    if (event.type === 'avoid') view.showAfterimages(source, event.fromLeft, event.toLeft);
  };
  showManual(colors.ship);
  const ship = createShip(colors.ship, false, onShipEvent);
  const enemy = createShip(colors.enemy, true, onShipEvent);
  const input = mode === 'demo' ? null : new PlayerInput(ship, field);
  const duel = new Duel(
    { ship, enemy },
    {
      ship: input ?? createAI(ship, enemy, Math.random),
      enemy:
        mode === 'training' && enemy.color === 'red'
          ? new DefensiveRedAI(enemy, ship, Math.random)
          : createAI(enemy, ship, Math.random),
    },
  );
  const view = new FieldView(field, ship, enemy);

  setTimeout(() => {
    opening.hide();
    let ticks = 0;
    const loop = runLoop(
      () => {
        if (duel.outcome) return;
        duel.tick();
        ticks += 1;
      },
      () => {
        view.render(ticks, Math.floor((ticks * TICK_MSEC) / 1000));
        if (!duel.outcome) return;
        view.showOutcome(duel.outcome);
        input?.stop();
        loop.stop();
        onEnd?.();
      },
    );
  }, OPENING_MSEC);
}
