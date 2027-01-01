import { isFromAllowedOrigin } from './allowed-origins.ts';

/** Tells a page whether the online mode is available to it, on any platform. */
export function answerOnlineStatus(
  { origin, host }: { origin?: string; host?: string },
  allowedOrigins: ReadonlySet<string>,
): { status: number; headers: Record<string, string> } {
  const headers = { Vary: 'Origin' };
  // Browsers leave the header out when the page is on this server.
  if (!origin) return { status: 204, headers };
  if (!isFromAllowedOrigin({ origin, host }, allowedOrigins)) return { status: 403, headers };
  return { status: 204, headers: { ...headers, 'Access-Control-Allow-Origin': origin } };
}
