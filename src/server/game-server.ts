import type { ShipColor } from '../game/ship.ts';
import {
  type ServerMessage,
  parseAction,
  parseChat,
  parseClientMessage,
  parseShip,
} from '../shared/messages.ts';
import { ONLINE_DUEL_PATH } from '../shared/paths.ts';
import { isFromAllowedOrigin } from './allowed-origins.ts';
import { Matchmaker } from './matchmaker.ts';

/** A WebSocket of any platform. */
export interface Connection {
  send(data: string): void;
  /** Does not wait for the other side, which may be gone. */
  close(): void;
}

/** What the platform reports about a connection. */
export interface Session {
  receive(data: string): void;
  /** May be called more than once. */
  leave(): void;
}

interface Player {
  readonly id: string;
  readonly connection: Connection;
  isSilent: boolean;
  lastChatAt: number;
}

/** Far larger than any valid message. The platform has to enforce it. */
export const MAX_MESSAGE_BYTES = 10_000;
/** Keeps the server from being overloaded. */
const MAX_CONNECTIONS = 100;
/** Chat goes to everyone, so no single player may flood it. */
const CHAT_INTERVAL_MSEC = 500;
/** A player who sends nothing for this long after a ping is gone. */
const PING_INTERVAL_MSEC = 25_000;

/**
 * Pairs players and relays their actions. The game itself runs in the browsers.
 * Uses nothing that only a certain platform has, so that the server can move to another one.
 */
export class GameServer {
  readonly #allowedOrigins: ReadonlySet<string>;
  readonly #maxConnections: number;
  readonly #matchmaker = new Matchmaker();
  readonly #players = new Map<string, Player>();
  #lastId = 0;
  /** Runs only while there are players, so that an idle server can sleep. */
  #pingTimer: ReturnType<typeof setInterval> | undefined;

  constructor(allowedOrigins: ReadonlySet<string>, maxConnections = MAX_CONNECTIONS) {
    this.#allowedOrigins = allowedOrigins;
    this.#maxConnections = maxConnections;
  }

  /** Returns the ship of the player, or the HTTP status to refuse the WebSocket with. */
  admit(request: { url?: string; origin?: string; host?: string }): ShipColor | number {
    const url = URL.parse(request.url ?? '', 'http://localhost');
    if (url?.pathname !== ONLINE_DUEL_PATH) return 404;
    // CORS does not apply to WebSocket, so the server itself has to turn other websites away.
    if (!isFromAllowedOrigin(request, this.#allowedOrigins)) return 403;
    if (this.#players.size >= this.#maxConnections) return 503;
    return parseShip(url.searchParams.get('ship')) ?? 400;
  }

  join(connection: Connection, ship: ShipColor): Session {
    this.#lastId += 1;
    const player: Player = {
      id: String(this.#lastId),
      connection,
      isSilent: false,
      lastChatAt: -Infinity,
    };
    this.#players.set(player.id, player);
    this.#pingTimer ??= setInterval(() => this.#ping(), PING_INTERVAL_MSEC);
    this.#announceDuelists();
    const pair = this.#matchmaker.join(player.id, ship);
    if (pair) {
      const [first, second] = pair;
      this.#send(first.id, { type: 'ready', match: { ship: first.color, enemy: second.color } });
      this.#send(second.id, { type: 'ready', match: { ship: second.color, enemy: first.color } });
    }
    return {
      receive: (data) => this.#receive(player, data),
      leave: () => this.#leave(player),
    };
  }

  #receive(player: Player, data: string): void {
    player.isSilent = false;
    const message = parseClientMessage(data);
    if (message?.type === 'action') this.#relay(player, message.action);
    if (message?.type === 'chat') this.#chat(player, message.text);
  }

  #relay({ id }: Player, data: unknown): void {
    const duelist = this.#matchmaker.find(id);
    if (!duelist) return;
    const action = parseAction(data, duelist.color);
    if (action) this.#send(duelist.foeId, { type: 'action', action });
  }

  #chat(player: Player, data: unknown): void {
    const text = parseChat(data);
    const now = performance.now();
    if (!text || now - player.lastChatAt < CHAT_INTERVAL_MSEC) return;
    player.lastChatAt = now;
    this.#broadcast({ type: 'chat', text });
  }

  #leave({ id }: Player): void {
    if (!this.#players.delete(id)) return;
    const winnerId = this.#matchmaker.leave(id);
    if (winnerId) this.#send(winnerId, { type: 'win' });
    this.#announceDuelists();
    if (this.#players.size > 0 || this.#pingTimer === undefined) return;
    clearInterval(this.#pingTimer);
    this.#pingTimer = undefined;
  }

  /** Not the ping of WebSocket, because neither browsers nor every platform can send it. */
  #ping(): void {
    for (const player of [...this.#players.values()]) {
      if (player.isSilent) {
        this.#leave(player);
        player.connection.close();
      } else {
        player.isSilent = true;
        this.#send(player.id, { type: 'ping' });
      }
    }
  }

  #announceDuelists(): void {
    this.#broadcast({ type: 'duelists', count: this.#players.size });
  }

  #broadcast(message: ServerMessage): void {
    for (const id of this.#players.keys()) this.#send(id, message);
  }

  #send(id: string, message: ServerMessage): void {
    this.#players.get(id)?.connection.send(JSON.stringify(message));
  }
}
