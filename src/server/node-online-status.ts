import type { RequestListener } from 'node:http';
import { ONLINE_STATUS_PATH } from '../shared/paths.ts';
import { answerOnlineStatus } from './online-status.ts';

/** Answers requests for the online status, and leaves other ones to the listener. */
export function withOnlineStatus(
  listener: RequestListener,
  allowedOrigins: ReadonlySet<string>,
): RequestListener {
  return (req, res) => {
    if (req.url !== ONLINE_STATUS_PATH) {
      listener(req, res);
      return;
    }
    const { status, headers } = answerOnlineStatus(req.headers, allowedOrigins);
    res.writeHead(status, headers).end();
  };
}
