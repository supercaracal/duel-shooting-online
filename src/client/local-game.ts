import { createAI } from '../game/ai.ts';
import { Duel, pickShipColors } from '../game/duel.ts';
import { type ShipEventListener, createShip } from '../game/ship.ts';
import { FieldView } from './field-view.ts';
import { fitField } from './fit-field.ts';
import { PlayerInput } from './input.ts';
import { TICK_MSEC, runLoop } from './loop.ts';
import { loadSounds } from './sound.ts';
import { createBlackout, createOpening } from './sprites.ts';

const OPENING_MSEC = 3000;
/** How long the demo shows the outcome before it moves on to the next duel. */
const OUTCOME_MSEC = 5000;

/** Starts a duel against an AI, or an endless series of duels between two AIs in the demo. */
export function startLocalGame({ isDemo }: { isDemo: boolean }): void {
  const field = document.querySelector<HTMLElement>('#field');
  if (!field) throw new Error('#field is missing');
  fitField(field);
  const playSound = loadSounds();
  if (!isDemo) {
    playDuel(field, playSound, { isDemo });
    return;
  }

  const initialChildren = [...field.children];
  const playNext = (): void => {
    // Reloading the page instead would mute the demo until the next click.
    field.replaceChildren(...initialChildren);
    playDuel(field, playSound, {
      isDemo,
      onEnd: () => {
        setTimeout(() => field.append(createBlackout(playNext)), OUTCOME_MSEC);
      },
    });
  };
  playNext();
}

function playDuel(
  field: HTMLElement,
  playSound: ReturnType<typeof loadSounds>,
  { isDemo, onEnd }: { isDemo: boolean; onEnd?: () => void },
): void {
  const opening = createOpening();
  field.append(opening.root);
  const onShipEvent: ShipEventListener = (source, event) => {
    if (!source.isEnemy) playSound(event.type);
    if (event.type === 'avoid') view.showAfterimages(source, event.fromLeft, event.toLeft);
  };
  const colors = pickShipColors(Math.random);
  const ship = createShip(colors.ship, false, onShipEvent);
  const enemy = createShip(colors.enemy, true, onShipEvent);
  const input = isDemo ? null : new PlayerInput(ship, field);
  const duel = new Duel(
    { ship, enemy },
    {
      ship: input ?? createAI(ship, enemy, Math.random),
      enemy: createAI(enemy, ship, Math.random),
    },
    { isDemo },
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
