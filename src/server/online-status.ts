import type { RequestListener } from 'node:http';
import { ONLINE_STATUS_PATH } from '../shared/paths.ts';
import { isFromAllowedOrigin } from './allowed-origins.ts';

/** Tells pages that the online mode is available, and leaves other requests to the listener. */
export function withOnlineStatus(
  listener: RequestListener,
  allowedOrigins: ReadonlySet<string>,
): RequestListener {
  return (req, res) => {
    if (req.url !== ONLINE_STATUS_PATH) {
      listener(req, res);
      return;
    }
    res.setHeader('Vary', 'Origin');
    const { origin } = req.headers;
    // Browsers leave the header out when the page is on this server.
    if (origin && !isFromAllowedOrigin(req.headers, allowedOrigins)) {
      res.writeHead(403).end();
      return;
    }
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
    res.writeHead(204).end();
  };
}
