import type { ShipColor } from '../game/ship.ts';
import type { ClientMessage, ServerMessage } from '../shared/messages.ts';
import { ONLINE_DUEL_PATH } from '../shared/paths.ts';
import { SERVER_URL } from './server-url.ts';

export interface ConnectionListener {
  onOpen: () => void;
  onMessage: (message: ServerMessage) => void;
  /** The connection was lost, or could not be opened at all. */
  onClose: (wasOpen: boolean) => void;
}

const MIN_RETRY_MSEC = 1000;
/** Long, because every attempt counts towards the daily limit of the host. */
const MAX_RETRY_MSEC = 60_000;
/** Longer than the interval of the pings from the server. */
const MAX_SILENCE_MSEC = 45_000;

/**
 * Connects to the game server, and tries again whenever the connection is lost, until the signal is
 * aborted. Returns a function that sends a message, or drops it while there is no connection.
 */
export function connectToServer(
  ship: ShipColor,
  { onOpen, onMessage, onClose }: ConnectionListener,
  signal: AbortSignal,
): (message: ClientMessage) => void {
  const url = `${SERVER_URL.replace(/^http/, 'ws')}${ONLINE_DUEL_PATH}?ship=${ship}`;
  let webSocket: WebSocket;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | undefined;

  const send = (message: ClientMessage): void => {
    if (webSocket.readyState === WebSocket.OPEN) webSocket.send(JSON.stringify(message));
  };

  const open = (): void => {
    webSocket = new WebSocket(url);
    const closing = new AbortController();
    const options = { signal: closing.signal };
    let isOpen = false;
    let isSilent = false;

    const close = (): void => {
      closing.abort();
      clearInterval(silenceTimer);
      signal.removeEventListener('abort', close);
      webSocket.close();
    };
    const lose = (): void => {
      close();
      onClose(isOpen);
      // The listener may have given up.
      if (signal.aborted) return;
      const delay = Math.min(MIN_RETRY_MSEC * 2 ** failures, MAX_RETRY_MSEC);
      failures += 1;
      // Spread out, so that a restarted server does not get everyone at once.
      retryTimer = setTimeout(open, delay * (0.5 + Math.random() / 2));
    };
    // The browser may take minutes to notice that the network is gone.
    const silenceTimer = setInterval(() => {
      if (isSilent) lose();
      isSilent = true;
    }, MAX_SILENCE_MSEC);

    signal.addEventListener('abort', close, { once: true });
    webSocket.addEventListener('close', lose, options);
    webSocket.addEventListener(
      'open',
      () => {
        isOpen = true;
        failures = 0;
        onOpen();
      },
      options,
    );
    webSocket.addEventListener(
      'message',
      ({ data }) => {
        isSilent = false;
        const message = JSON.parse(data) as ServerMessage;
        if (message.type === 'ping') send({ type: 'pong' });
        else onMessage(message);
      },
      options,
    );
  };

  signal.addEventListener('abort', () => clearTimeout(retryTimer), { once: true });
  open();
  return send;
}
