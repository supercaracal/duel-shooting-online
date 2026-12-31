/** In index.html. An empty URL means that the online mode is not available. */
const EMPTY_META = '<meta name="online-server-url" content="" />';

/** Returns the origin of the URL, or null when there is none. */
export function parseServerUrl(value: string | undefined): string | null {
  if (!value) return null;
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`ONLINE_SERVER_URL must be like http://localhost:8080, but is ${value}`);
  }
  return url.origin;
}

/** Tells the page where the server of the online mode is. */
export function embedServerUrl(html: string, url: string): string {
  if (!html.includes(EMPTY_META)) throw new Error('The page has no place for the server URL');
  const escaped = url.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return html.replace(EMPTY_META, () => EMPTY_META.replace('""', () => `"${escaped}"`));
}

/** Used by the page to read the embedded URL. */
export function readServerUrl(page: Document): string | null {
  return page.querySelector<HTMLMetaElement>('meta[name="online-server-url"]')?.content || null;
}
