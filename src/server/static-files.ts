import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { RequestListener } from 'node:http';
import { extname, join, relative, sep } from 'node:path';
import { embedServerUrl } from '../shared/online-server.ts';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
};

/**
 * Serves the files that are in the directory at startup. Requests only look up the loaded files, so
 * they can never reach anything outside the directory.
 * The page offers the online mode only if there is a URL for it.
 */
export function serveFiles(
  directory: string,
  onlineServerUrl: string | null = null,
): RequestListener {
  const files = loadFiles(directory);
  const page = files.get('/index.html');
  if (page && onlineServerUrl) {
    page.body = Buffer.from(embedServerUrl(page.body.toString(), onlineServerUrl));
  }

  return (req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const path = (req.url ?? '/').replace(/\?.*$/, '');
    const file = files.get(path === '/' ? '/index.html' : path);
    if (!file) {
      res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not Found');
      return;
    }

    const { body, type } = file;
    const headers = {
      'Content-Type': type,
      'Accept-Ranges': 'bytes',
      // The build puts a hash of the content in these names, so a URL never changes its content.
      ...(path.startsWith('/assets/') && {
        'Cache-Control': 'public, max-age=31536000, immutable',
      }),
    };
    // Without ETags, the condition in If-Range never holds, so the whole file is sent.
    const isWhole = req.method === 'HEAD' || req.headers['if-range'] !== undefined;
    const range = isWhole ? undefined : parseRange(req.headers.range, body.length);
    if (!range) {
      res.writeHead(200, { ...headers, 'Content-Length': body.length }).end(body);
      return;
    }
    const { start, end } = range;
    if (start >= end) {
      res.writeHead(416, { 'Content-Range': `bytes */${body.length}` }).end();
      return;
    }
    res
      .writeHead(206, {
        ...headers,
        'Content-Length': end - start,
        'Content-Range': `bytes ${start}-${end - 1}/${body.length}`,
      })
      .end(body.subarray(start, end));
  };
}

function loadFiles(directory: string) {
  const files = new Map<string, { body: Buffer; type: string }>();
  // The development game server runs without a build.
  if (!existsSync(directory)) return files;
  for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const path = join(entry.parentPath, entry.name);
    files.set(`/${relative(directory, path).replaceAll(sep, '/')}`, {
      body: readFileSync(path),
      type: CONTENT_TYPES[extname(path)] ?? 'application/octet-stream',
    });
  }
  return files;
}

/**
 * Safari may request sounds in ranges. The end is exclusive, and an empty range cannot be satisfied.
 * Returns undefined for headers to ignore, including multiple ranges.
 */
function parseRange(header: string | undefined, size: number) {
  const [, first, last] = /^bytes=(\d*)-(\d*)$/.exec(header ?? '') ?? [];
  if (!first && !last) return undefined;
  if (!first) return { start: Math.max(size - Number(last), 0), end: size };
  if (last && Number(last) < Number(first)) return undefined;
  return { start: Number(first), end: last ? Math.min(Number(last) + 1, size) : size };
}
