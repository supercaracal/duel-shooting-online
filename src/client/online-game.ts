import type { Outcome } from '../game/duel.ts';
import { OnlineDuel } from '../game/online-duel.ts';
import { type ShipColor, type ShipEventListener, createShip } from '../game/ship.ts';
import type { Match, ShipAction } from '../game/sync.ts';
import { openChat } from './chat.ts';
import { showClock } from './clock.ts';
import { allowDuelMenu } from './duel-menu.ts';
import { FieldView } from './field-view.ts';
import { fitField } from './fit-field.ts';
import { PlayerInput } from './input.ts';
import { onEscape } from './keyboard.ts';
import { TICK_MSEC, runLoop } from './loop.ts';
import { drawManualShips, showManual } from './manual.ts';
import { offerPlayAgain } from './play-again.ts';
import { connectToServer } from './server-connection.ts';
import { chooseShip } from './ship-choice.ts';
import { loadSounds } from './sound.ts';
import { createMessage, createOpening } from './sprites.ts';
import { runLater } from './timer.ts';

const ENGAGED_MSEC = 7000;
/** Browsers still run timers in hidden tabs at least once a minute. */
const MAX_GAP_MSEC = 90_000;
const BACKGROUND_INTERVAL_MSEC = 1000;

function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`${selector} is missing`);
  return element;
}

/**
 * Lets the player choose a ship for a duel against another player.
 * Calls back when the player wants to leave. Returns a function that quits the mode at any time, which loses a duel in progress, and leaves the
 * field as it was.
 */
export function startOnlineGame(onExit: () => void): () => void {
  const field = find('#field');
  const chatForm = find<HTMLFormElement>('#chat');
  const duelists = find('#duelists');
  const quitting = new AbortController();
  const { signal: quitSignal } = quitting;
  const originalChildren = [...field.children];
  fitField(field, quitSignal, chatForm);
  showClock(field, quitSignal);
  drawManualShips();

  const playSound = loadSounds();
  const initialChildren = [...field.children];

  function choose(initial?: ShipColor): void {
    field.replaceChildren(...initialChildren);
    duelists.textContent = 'Duelists: -';
    // Before connecting, so that nobody is matched with a player who is still choosing.
    chooseShip(field, { onChoose: join, onCancel: onExit, initial }, quitSignal);
  }

  /** Connects to the server for a single duel. */
  function join(color: ShipColor): void {
    /** Aborted when the duel ends, too. */
    const ending = new AbortController();
    const signal = AbortSignal.any([quitSignal, ending.signal]);
    const opening = createOpening();
    let message = createMessage('Connecting to the server.', '#99ff99');
    field.append(opening.root, message);

    function showMessage(text: string, textColor: string): HTMLElement {
      message.remove();
      message = createMessage(text, textColor);
      field.append(message);
      return message;
    }

    const chat = openChat(field, chatForm, (text) => send({ type: 'chat', text }), signal);
    const waiting = new AbortController();
    onEscape(onExit, AbortSignal.any([signal, waiting.signal]));
    /** Both are null while waiting for an opponent. */
    let receive: ((action: ShipAction) => void) | null = null;
    let endDuel: ((outcome: Outcome | 'disconnected') => void) | null = null;

    function startDuel(match: Match): void {
      waiting.abort();
      const onShipEvent: ShipEventListener = (source, event) => {
        if (!source.isEnemy) playSound(event.type);
        if (event.type === 'dodge') view.showAfterimages(source, event.fromLeft, event.toLeft);
      };
      showManual(match.ship);
      const ship = createShip(match.ship, false, onShipEvent);
      const enemy = createShip(match.enemy, true, onShipEvent);
      const input = new PlayerInput(ship, field, signal);
      const duel = new OnlineDuel({ ship, enemy }, input, (action) =>
        send({ type: 'action', action }),
      );
      const view = new FieldView(field, ship, enemy);

      opening.hide();
      const engaged = showMessage('Engaged!', '#ff9999');
      runLater(ENGAGED_MSEC, signal, () => engaged.remove());

      // The opponent does not wait, so the duel goes on behind the menu.
      allowDuelMenu(
        field,
        {
          message: 'Leave the duel? You will lose.',
          resume: 'Keep fighting',
          exit: 'Leave',
          onOpen: () => engaged.remove(),
          onExit,
        },
        signal,
      );

      let ticks = 0;
      const render = (): void => view.render(ticks, Math.floor((ticks * TICK_MSEC) / 1000));
      const loop = runLoop(
        () => {
          duel.tick();
          ticks += 1;
          if (duel.isLost) endDuel?.('lose');
        },
        render,
        signal,
        MAX_GAP_MSEC,
      );
      // The opponent does not wait, so the duel continues while this tab is hidden.
      const timer = setInterval(() => loop.catchUp(), BACKGROUND_INTERVAL_MSEC);
      signal.addEventListener('abort', () => clearInterval(timer), { once: true });
      receive = (action) => {
        loop.catchUp();
        if (!duel.isLost) duel.receive(action);
      };

      endDuel = (outcome) => {
        endDuel = null;
        ending.abort();
        render();
        message.remove();
        if (outcome === 'disconnected') showMessage('Connection lost.', '#ff9999');
        else view.showOutcome(outcome);
        offerPlayAgain(field, { onAccept: () => choose(color), onExit }, quitSignal);
      };
    }

    /** Does not join the queue again by itself, because the player may have left the computer. */
    function stopWaiting(): void {
      ending.abort();
      opening.hide();
      showMessage('No opponent came.', '#ff9999');
      offerPlayAgain(field, { onAccept: () => choose(color), onExit }, quitSignal);
    }

    // Aborting the signal reports a loss to the server, and keeps the winner from being matched again.
    const send = connectToServer(
      color,
      {
        onOpen: () => showMessage('Waiting for an opponent.', '#99ff99'),
        onMessage: (message) => {
          switch (message.type) {
            case 'duelists':
              duelists.textContent = `Duelists: ${message.count}`;
              break;
            case 'chat':
              chat.show(message.text);
              break;
            case 'ready':
              startDuel(message.match);
              break;
            case 'action':
              receive?.(message.action);
              break;
            case 'win':
              endDuel?.('win');
              break;
            case 'idle':
              if (endDuel) endDuel('disconnected');
              else stopWaiting();
              break;
          }
        },
        // While waiting, the client reconnects automatically and rejoins the queue.
        onClose: (wasOpen) => {
          if (endDuel) endDuel('disconnected');
          else if (wasOpen) showMessage('Connecting to the server.', '#99ff99');
          // The browser does not tell the reason.
          else showMessage('The server is full or down. Retrying.', '#ff9999');
        },
      },
      signal,
    );
  }

  choose();
  return () => {
    quitting.abort();
    field.replaceChildren(...originalChildren);
  };
}
