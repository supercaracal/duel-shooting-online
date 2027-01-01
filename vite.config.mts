import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { ONLINE_DUEL_PATH, ONLINE_STATUS_PATH } from './src/shared/paths.ts';
import { parseOrigin } from './src/shared/origin.ts';

const { ONLINE_SERVER_URL } = process.env;

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages subpath.
  base: './',
  define: {
    'import.meta.env.ONLINE_SERVER_URL': JSON.stringify(
      ONLINE_SERVER_URL ? parseOrigin(ONLINE_SERVER_URL) : '',
    ),
  },
  plugins: [
    {
      name: 'include-manual',
      transformIndexHtml: {
        // Runs before Vite resolves the URLs, because the development server needs other ones.
        order: 'pre',
        handler: (html, { server }) => {
          const page = html.replace('<!-- manual -->', () =>
            readFileSync('src/client/manual.html', 'utf8'),
          );
          // The browser cannot go above the root, so the development server needs another URL.
          return server ? page.replaceAll('../../assets/', `/@fs${resolve('assets')}/`) : page;
        },
      },
    },
  ],
  server: {
    // Sounds and images are outside the root.
    fs: { allow: ['../..'] },
    // The online mode needs the game server: npm run dev:server
    proxy: {
      // Only these paths, because others may start with them, such as those of source files.
      [`^${ONLINE_STATUS_PATH}$`]: 'http://localhost:8080',
      [`^${ONLINE_DUEL_PATH}\\?`]: { target: 'http://localhost:8080', ws: true },
    },
  },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
    // Some tests play a hundred duels or start a server, which takes long on a busy computer.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    expect: { poll: { timeout: 10_000 } },
  },
});
