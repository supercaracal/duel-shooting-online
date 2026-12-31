import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { parseServerUrl } from '../shared/online-server.ts';
import { startGameServer } from './game-server.ts';
import { serveFiles } from './static-files.ts';

const port = Number(process.env.PORT ?? 8080);
const onlineServerUrl = parseServerUrl(process.env.ONLINE_SERVER_URL);

const httpServer = createServer(
  serveFiles(fileURLToPath(new URL('../../dist/client', import.meta.url)), onlineServerUrl),
);
if (onlineServerUrl) startGameServer(httpServer);
httpServer.listen(port, () => {
  console.log(`Listening on http://localhost:${port}/`);
  console.log(
    onlineServerUrl
      ? `Online mode: enabled at ${onlineServerUrl}`
      : 'Online mode: disabled (set ONLINE_SERVER_URL to enable it)',
  );
});
