import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { startGameServer } from './game-server.ts';

const port = Number(process.env.PORT ?? 8080);

const app = express();
app.disable('x-powered-by');
app.use(express.static(fileURLToPath(new URL('../../dist/client', import.meta.url))));

const httpServer = createServer(app);
startGameServer(httpServer);
httpServer.listen(port, () => {
  console.log(`Listening on http://localhost:${port}/online.html`);
});
