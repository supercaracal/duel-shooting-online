import { ONLINE_STATUS_PATH } from '../shared/online-status.ts';
import { SERVER_URL } from './server-url.ts';

/** Asks the game server whether it is there and accepts this page. */
export async function isOnlineAvailable(signal: AbortSignal): Promise<boolean> {
  try {
    const { status } = await fetch(SERVER_URL + ONLINE_STATUS_PATH, { cache: 'no-store', signal });
    return status === 204;
  } catch {
    return false;
  }
}
