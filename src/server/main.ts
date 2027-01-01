import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseAllowedOrigins } from './allowed-origins.ts';
import { startGameServer } from './game-server.ts';
import { withOnlineStatus } from './online-status.ts';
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
startGameServer(httpServer, allowedOrigins);
httpServer.listen(port, () => console.log(`Listening on http://localhost:${port}/`));
