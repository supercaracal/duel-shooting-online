/** Returns the origin of the URL of a website, such as https://example.com. */
export function parseOrigin(value: string): string {
  const url = URL.canParse(value) ? new URL(value) : null;
  if (!url || !['http:', 'https:'].includes(url.protocol)) {
    throw new Error(`A URL must be like https://example.com, but is ${value}`);
  }
  return url.origin;
}
