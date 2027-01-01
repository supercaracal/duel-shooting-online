import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import {
  type ClientToServerEvents,
  type ServerToClientEvents,
  parseAction,
  parseChat,
  parseEntry,
} from '../shared/messages.ts';
import { isFromAllowedOrigin } from './allowed-origins.ts';
import { Matchmaker } from './matchmaker.ts';

export type GameServer = Server<ClientToServerEvents, ServerToClientEvents>;

/** Far larger than any valid message. */
const MAX_MESSAGE_BYTES = 10_000;
/** Keeps the server from being overloaded. */
const MAX_CONNECTIONS = 100;
/** Chat goes to everyone, so no single player may flood it. */
const CHAT_INTERVAL_MSEC = 500;

/** Pairs players and relays their actions. The game itself runs in the browsers. */
export function startGameServer(
  httpServer: HttpServer,
  allowedOrigins: ReadonlySet<string>,
  maxConnections = MAX_CONNECTIONS,
): GameServer {
  const io: GameServer = new Server(httpServer, {
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    // Browsers always tell the origin of a WebSocket, but not that of every other request.
    transports: ['websocket'],
    // CORS does not apply to WebSocket, so the server itself has to turn other websites away.
    allowRequest: (req, callback) => {
      const hasRoom = io.engine.clientsCount < maxConnections;
      callback(null, hasRoom && isFromAllowedOrigin(req, allowedOrigins));
    },
  });
  const matchmaker = new Matchmaker();
  const announceDuelists = () => io.emit('duelists', io.of('/').sockets.size);

  io.on('connection', (socket) => {
    const entry = parseEntry(socket.handshake.auth);
    if (!entry) {
      socket.disconnect();
      return;
    }
    let lastChatAt = -Infinity;

    socket.on('action', (data) => {
      const duelist = matchmaker.find(socket.id);
      if (!duelist) return;
      const action = parseAction(data, duelist.color);
      if (action) io.to(duelist.foeId).emit('action', action);
    });

    socket.on('chat', (data) => {
      const text = parseChat(data);
      const now = performance.now();
      if (!text || now - lastChatAt < CHAT_INTERVAL_MSEC) return;
      lastChatAt = now;
      io.emit('chat', text);
    });

    socket.on('disconnect', () => {
      const winnerId = matchmaker.leave(socket.id);
      if (winnerId) io.to(winnerId).emit('win');
      announceDuelists();
    });

    announceDuelists();
    const pair = matchmaker.join(socket.id, entry.ship);
    if (!pair) return;
    const [first, second] = pair;
    io.to(first.id).emit('ready', { ship: first.color, enemy: second.color });
    io.to(second.id).emit('ready', { ship: second.color, enemy: first.color });
  });

  return io;
}
