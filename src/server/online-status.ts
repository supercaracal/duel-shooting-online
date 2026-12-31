import type { RequestListener } from 'node:http';
import { ONLINE_STATUS_PATH } from '../shared/online-status.ts';

/** Tells pages that the online mode is available, and leaves other requests to the listener. */
export function withOnlineStatus(listener: RequestListener): RequestListener {
  return (req, res) => {
    if (req.url === ONLINE_STATUS_PATH) res.writeHead(204).end();
    else listener(req, res);
  };
}
