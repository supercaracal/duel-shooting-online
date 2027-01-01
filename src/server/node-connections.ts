import { type Server, STATUS_CODES } from 'node:http';
import { WebSocketServer } from 'ws';
import { type GameServer, MAX_MESSAGE_BYTES } from './game-server.ts';

/** Connects the game server to the WebSockets of an HTTP server of Node.js. */
export function acceptPlayers(httpServer: Server, gameServer: GameServer): void {
  const webSockets = new WebSocketServer({ noServer: true, maxPayload: MAX_MESSAGE_BYTES });

  httpServer.on('upgrade', (req, socket, head) => {
    const { origin, host } = req.headers;
    // Without the address, which would be the same for everyone behind a reverse proxy.
    const ship = gameServer.admit({ url: req.url, origin, host });
    if (typeof ship === 'number') {
      // Without a listener, a lost connection would stop the whole server.
      socket.on('error', () => socket.destroy());
      socket.end(`HTTP/1.1 ${ship} ${STATUS_CODES[ship]}\r\nConnection: close\r\n\r\n`);
      return;
    }
    webSockets.handleUpgrade(req, socket, head, (webSocket) => {
      const session = gameServer.join(
        { send: (data) => webSocket.send(data), close: () => webSocket.terminate() },
        ship,
      );
      webSocket.on('message', (data, isBinary) => {
        session.receive(isBinary ? '' : data.toString());
      });
      // Such as a message that is too large. The close event follows.
      webSocket.on('error', () => undefined);
      webSocket.on('close', () => session.leave());
    });
  });
}
