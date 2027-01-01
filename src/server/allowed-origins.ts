import type { IncomingMessage } from 'node:http';
import { parseOrigin } from '../shared/origin.ts';

/** Parses a list separated by commas. */
export function parseAllowedOrigins(value = ''): ReadonlySet<string> {
  return new Set(
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .map(parseOrigin),
  );
}

/**
 * Tells whether the request comes from a page of this server itself or of an allowed origin.
 * Browsers do not let pages change the header, but other programs can send anything.
 */
export function isFromAllowedOrigin(
  { headers: { origin, host } }: IncomingMessage,
  allowedOrigins: ReadonlySet<string>,
): boolean {
  if (!origin || !URL.canParse(origin)) return false;
  return allowedOrigins.has(origin) || new URL(origin).host === host;
}
