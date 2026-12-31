import { ONLINE_STATUS_PATH } from '../shared/online-status.ts';

/** Asks the host of the page whether it runs the server of the online mode. */
export async function isOnlineAvailable(signal: AbortSignal): Promise<boolean> {
  try {
    const { status } = await fetch(ONLINE_STATUS_PATH, { cache: 'no-store', signal });
    return status === 204;
  } catch {
    return false;
  }
}
