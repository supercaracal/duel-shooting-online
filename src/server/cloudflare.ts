import { ONLINE_DUEL_PATH, ONLINE_STATUS_PATH } from '../shared/paths.ts';
import { isFromAllowedOrigin, parseAllowedOrigins } from './allowed-origins.ts';
import { GameServer, MAX_MESSAGE_BYTES } from './game-server.ts';
import { logToCloudflare } from './log.ts';
import { answerOnlineStatus } from './online-status.ts';

interface Env {
  ALLOWED_ORIGINS: string;
  GAME_ROOM: DurableObjectNamespace;
}

/** The code of a WebSocket that is closed because of a message that is too large. */
const MESSAGE_TOO_BIG = 1009;

function readHeaders({ headers }: Request): { origin?: string; host?: string } {
  return { origin: headers.get('Origin') ?? undefined, host: headers.get('Host') ?? undefined };
}

/** Messages of up to 32 MiB arrive, so the size is checked before anything copies them. */
function isTooLarge(data: string | ArrayBuffer | Blob): boolean {
  if (typeof data !== 'string') {
    return (data instanceof ArrayBuffer ? data.byteLength : data.size) > MAX_MESSAGE_BYTES;
  }
  // A string never has fewer bytes of UTF-8 than units of UTF-16.
  return (
    data.length > MAX_MESSAGE_BYTES || new TextEncoder().encode(data).length > MAX_MESSAGE_BYTES
  );
}

/** Connects the game server to the WebSockets of Cloudflare. */
export class GameRoom implements DurableObject {
  readonly #gameServer: GameServer;

  constructor(_state: DurableObjectState, env: Env) {
    this.#gameServer = new GameServer(parseAllowedOrigins(env.ALLOWED_ORIGINS), logToCloudflare);
  }

  fetch(request: Request): Response {
    // Cloudflare sets it itself, so players cannot forge it.
    const address = request.headers.get('CF-Connecting-IP') ?? undefined;
    const ship = this.#gameServer.admit({ url: request.url, ...readHeaders(request), address });
    if (typeof ship === 'number') return new Response(null, { status: ship });

    const { 0: client, 1: webSocket } = new WebSocketPair();
    // Not the WebSockets that let the object hibernate, because it would forget the players.
    webSocket.accept();
    const session = this.#gameServer.join(
      {
        send: (data) => {
          // Sending throws once the WebSocket is closing, which must not affect other players.
          if (webSocket.readyState === WebSocket.OPEN) webSocket.send(data);
        },
        close: (code) => webSocket.close(code),
      },
      ship,
      address,
    );
    webSocket.addEventListener('message', ({ data }) => {
      if (isTooLarge(data)) session.expel('too_large', MESSAGE_TOO_BIG);
      else session.receive(typeof data === 'string' ? data : '');
    });
    webSocket.addEventListener('error', () => session.leave());
    webSocket.addEventListener('close', () => {
      session.leave();
      webSocket.close();
    });
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname === ONLINE_STATUS_PATH) {
      const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
      return new Response(null, answerOnlineStatus(readHeaders(request), allowedOrigins));
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response(null, { status: 404 });
    }
    // Refused here already, because every request to the room counts towards the free plan.
    if (pathname !== ONLINE_DUEL_PATH) return new Response(null, { status: 404 });
    const allowedOrigins = parseAllowedOrigins(env.ALLOWED_ORIGINS);
    if (!isFromAllowedOrigin(readHeaders(request), allowedOrigins)) {
      return new Response(null, { status: 403 });
    }
    // Everyone has to be in the same room to meet. It stays where it was first created.
    return env.GAME_ROOM.getByName('main', { locationHint: 'apac-ne' }).fetch(request);
  },
} satisfies ExportedHandler<Env>;
