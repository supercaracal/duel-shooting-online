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
import { toNetwork } from './network.ts';
import { RateLimiter } from './rate-limiter.ts';
import { Referee } from './referee.ts';

/** A WebSocket of any platform. */
export interface Connection {
  send(data: string): void;
  /** Does not wait for the other side, which may be gone. */
  close(code?: number): void;
}

/** What the platform reports about a connection. */
export interface Session {
  /** Has to get every message, even one without text as an empty string, to limit the rate. */
  receive(data: string): void;
  /** The connection is gone. May be called more than once. */
  leave(): void;
  /** Throws the player out. The connection still counts until leave is called. */
  expel(closeCode?: number): void;
}

interface Player {
  readonly id: string;
  readonly connection: Connection;
  isSilent: boolean;
  lastChatAt: number;
  /** When the player last did anything, or got an opponent. */
  lastActiveAt: number;
  readonly network: string | undefined;
  readonly messages: RateLimiter;
  readonly referee: Referee;
}

/** Far larger than any valid message. The platform has to enforce it. */
export const MAX_MESSAGE_BYTES = 10_000;
/** Keeps the server from being overloaded. */
const MAX_CONNECTIONS = 100;
/** Keeps one person from taking all the connections. Players behind one router share it. */
const MAX_CONNECTIONS_PER_NETWORK = 10;
/** More than the game ever sends. Hosts may charge for every message. */
const MESSAGES_PER_SEC = 30;
/** A bad network can hold messages back and then deliver them all at once. */
const MESSAGE_BURST = 300;
/** Chat goes to everyone, so no single player may flood it. */
const CHAT_INTERVAL_MSEC = 500;
/** A player who sends nothing for this long after a ping is gone. */
const PING_INTERVAL_MSEC = 25_000;
/** Someone who forgot to close the page must not keep the server running. */
const MAX_IDLE_MSEC = 10 * 60_000;

/**
 * Pairs players and relays their actions. The game itself runs in the browsers.
 * Uses nothing that only a certain platform has, so that the server can move to another one.
 */
export class GameServer {
  readonly #allowedOrigins: ReadonlySet<string>;
  readonly #maxConnections: number;
  readonly #matchmaker = new Matchmaker();
  readonly #players = new Map<string, Player>();
  /** Also those of expelled players, which some platforms cannot close by force. */
  readonly #connections = new Set<Player>();
  #lastId = 0;
  /** Runs only while there are players, so that an idle server can sleep. */
  #pingTimer: ReturnType<typeof setInterval> | undefined;

  constructor(allowedOrigins: ReadonlySet<string>, maxConnections = MAX_CONNECTIONS) {
    this.#allowedOrigins = allowedOrigins;
    this.#maxConnections = maxConnections;
  }

  /**
   * Returns the ship of the player, or the HTTP status to refuse the WebSocket with.
   * The address must come from the platform itself, because players can forge most headers.
   * Without it, there is no limit per network.
   */
  admit(request: {
    url?: string;
    origin?: string;
    host?: string;
    address?: string;
  }): ShipColor | number {
    const url = URL.parse(request.url ?? '', 'http://localhost');
    if (url?.pathname !== ONLINE_DUEL_PATH) return 404;
    // CORS does not apply to WebSocket, so the server itself has to turn other websites away.
    if (!isFromAllowedOrigin(request, this.#allowedOrigins)) return 403;
    if (this.#connections.size >= this.#maxConnections) return 503;
    if (request.address && this.#isCrowded(toNetwork(request.address))) return 429;
    return parseShip(url.searchParams.get('ship')) ?? 400;
  }

  join(connection: Connection, ship: ShipColor, address?: string): Session {
    this.#lastId += 1;
    const player: Player = {
      id: String(this.#lastId),
      connection,
      isSilent: false,
      lastChatAt: -Infinity,
      lastActiveAt: performance.now(),
      network: address && toNetwork(address),
      messages: new RateLimiter(1000 / MESSAGES_PER_SEC, MESSAGE_BURST),
      referee: new Referee(ship),
    };
    this.#players.set(player.id, player);
    this.#connections.add(player);
    this.#pingTimer ??= setInterval(() => this.#ping(), PING_INTERVAL_MSEC);
    this.#announceDuelists();
    const pair = this.#matchmaker.join(player.id, ship);
    if (pair) {
      const [first, second] = pair;
      const foe = this.#players.get(first.id);
      if (foe) foe.lastActiveAt = player.lastActiveAt;
      this.#send(first.id, { type: 'ready', match: { ship: first.color, enemy: second.color } });
      this.#send(second.id, { type: 'ready', match: { ship: second.color, enemy: first.color } });
    }
    return {
      receive: (data) => this.#receive(player, data),
      leave: () => this.#leave(player),
      expel: (closeCode) => this.#expel(player, closeCode),
    };
  }

  #isCrowded(network: string): boolean {
    const neighbors = [...this.#connections].filter((player) => player.network === network);
    return neighbors.length >= MAX_CONNECTIONS_PER_NETWORK;
  }

  #receive(player: Player, data: string): void {
    // Messages can still arrive while the connection is closing.
    if (!this.#players.has(player.id)) return;
    if (!player.messages.use()) {
      this.#expel(player);
      return;
    }
    player.isSilent = false;
    const message = parseClientMessage(data);
    if (message?.type === 'action') this.#relay(player, message.action);
    if (message?.type === 'chat') this.#chat(player, message.text);
  }

  #relay(player: Player, data: unknown): void {
    const duelist = this.#matchmaker.find(player.id);
    if (!duelist) return;
    const action = parseAction(data, duelist.color);
    if (!action) return;
    if (!player.referee.isFair(action)) {
      this.#expel(player);
      return;
    }
    player.lastActiveAt = performance.now();
    this.#send(duelist.foeId, { type: 'action', action });
  }

  #chat(player: Player, data: unknown): void {
    const text = parseChat(data);
    const now = performance.now();
    if (!text || now - player.lastChatAt < CHAT_INTERVAL_MSEC) return;
    player.lastChatAt = now;
    player.lastActiveAt = now;
    this.#broadcast({ type: 'chat', text });
  }

  #leave(player: Player): void {
    this.#connections.delete(player);
    this.#remove(player);
  }

  /** Takes the player out of the game. */
  #remove({ id }: Player): void {
    if (!this.#players.delete(id)) return;
    const winnerId = this.#matchmaker.leave(id);
    if (winnerId) this.#send(winnerId, { type: 'win' });
    this.#announceDuelists();
    if (this.#players.size > 0 || this.#pingTimer === undefined) return;
    clearInterval(this.#pingTimer);
    this.#pingTimer = undefined;
  }

  /**
   * The opponent wins. The connection keeps its place, because a client that does not answer the
   * closing can stay connected.
   */
  #expel(player: Player, closeCode?: number): void {
    if (!this.#players.has(player.id)) return;
    this.#remove(player);
    player.connection.close(closeCode);
  }

  /** Not the ping of WebSocket, because neither browsers nor every platform can send it. */
  #ping(): void {
    for (const player of [...this.#players.values()]) {
      if (player.isSilent) {
        this.#expel(player);
      } else if (performance.now() - player.lastActiveAt >= MAX_IDLE_MSEC) {
        this.#send(player.id, { type: 'idle' });
        this.#expel(player);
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
