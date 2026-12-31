import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { startGameServer } from './game-server.ts';
import { withOnlineStatus } from './online-status.ts';
import { serveFiles } from './static-files.ts';

const port = Number(process.env.PORT ?? 8080);

const httpServer = createServer(
  withOnlineStatus(serveFiles(fileURLToPath(new URL('../../dist/client', import.meta.url)))),
);
startGameServer(httpServer);
httpServer.listen(port, () => console.log(`Listening on http://localhost:${port}/`));
