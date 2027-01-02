import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseAllowedOrigins } from './allowed-origins.ts';
import { GameServer } from './game-server.ts';
import { logToConsole } from './log.ts';
import { acceptPlayers } from './node-connections.ts';
import { withOnlineStatus } from './node-online-status.ts';
import { serveFiles } from './static-files.ts';

const port = Number(process.env.PORT ?? 8080);
/** Of pages on other hosts. */
const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS);

const httpServer = createServer(
  withOnlineStatus(
    serveFiles(fileURLToPath(new URL('../../dist/client', import.meta.url))),
    allowedOrigins,
  ),
);
acceptPlayers(httpServer, new GameServer(allowedOrigins, logToConsole));
httpServer.listen(port, () => console.log(`Listening on http://localhost:${port}/`));
