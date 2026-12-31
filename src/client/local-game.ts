import { DefensiveRedAI, createAI } from '../game/ai.ts';
import { Duel, pickEnemyColor, pickShipColors } from '../game/duel.ts';
import { rateDuel } from '../game/rating.ts';
import { COLORS, type ShipColor, type ShipEventListener, createShip } from '../game/ship.ts';
import { showClock } from './clock.ts';
import { FieldView } from './field-view.ts';
import { fitField } from './fit-field.ts';
import { PlayerInput } from './input.ts';
import { TICK_MSEC, runLoop } from './loop.ts';
import { drawManualShips, showManual } from './manual.ts';
import { allowPause } from './pause.ts';
import { offerPlayAgain } from './play-again.ts';
import { chooseShip } from './ship-choice.ts';
import { loadSounds } from './sound.ts';
import { createBlackout, createOpening } from './sprites.ts';

const OPENING_MSEC = 3000;
/** How long the demo shows the outcome before it moves on to the next duel. */
const OUTCOME_MSEC = 5000;

type Mode = 'demo' | 'offline' | 'training';

/**
 * Lets the player choose a ship for a duel against an AI, which only defends itself in the training
 * mode. The demo is an endless series of duels between two AIs instead.
 */
export function startLocalGame(mode: Mode): void {
  const field = document.querySelector<HTMLElement>('#field');
  if (!field) throw new Error('#field is missing');
  fitField(field);
  showClock(field);
  drawManualShips();
  const playSound = loadSounds();
  const initialChildren = [...field.children];
  if (mode !== 'demo') {
    const choose = (initial?: ShipColor): void => {
      field.replaceChildren(...initialChildren);
      chooseShip(field, start, initial);
    };
    const start = (ship: ShipColor): void => {
      const enemy = mode === 'training' ? 'red' : pickEnemyColor(Math.random, ship);
      playDuel(field, playSound, {
        mode,
        colors: { ship, enemy, ...requestedEnemy(mode) },
        onEnd: () => offerPlayAgain(field, () => choose(ship)),
      });
    };
    choose();
    return;
  }

  const playNext = (): void => {
    // Reloading the page instead would mute the demo until the next click.
    field.replaceChildren(...initialChildren);
    playDuel(field, playSound, {
      mode,
      colors: pickShipColors(Math.random),
      onEnd: () => {
        setTimeout(() => field.append(createBlackout(playNext)), OUTCOME_MSEC);
      },
    });
  };
  playNext();
}

/** For development only: offline.html?enemy=olive chooses the enemy. */
function requestedEnemy(mode: Mode): { enemy?: ShipColor } {
  if (!import.meta.env.DEV || mode !== 'offline') return {};
  const name = new URLSearchParams(location.search).get('enemy');
  const enemy = COLORS.find((color) => color === name);
  return enemy ? { enemy } : {};
}

function playDuel(
  field: HTMLElement,
  playSound: ReturnType<typeof loadSounds>,
  {
    mode,
    colors,
    onEnd,
  }: { mode: Mode; colors: { ship: ShipColor; enemy: ShipColor }; onEnd: () => void },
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
    const pause = allowPause(field, () => input?.discardCommand());
    const loop = runLoop(
      () => {
        if (duel.outcome || pause.isActive) return;
        duel.tick();
        ticks += 1;
      },
      () => {
        view.render(ticks, Math.floor((ticks * TICK_MSEC) / 1000));
        if (!duel.outcome) return;
        view.showOutcome(duel.outcome);
        // The enemy never shoots in the training mode, so there is nothing to rate.
        if (mode !== 'training') {
          view.showRating(rateDuel(duel.outcome, ship, enemy, (ticks * TICK_MSEC) / 1000));
        }
        input?.stop();
        pause.stop();
        loop.stop();
        onEnd();
      },
    );
  }, OPENING_MSEC);
}
