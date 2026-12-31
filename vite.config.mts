import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { embedServerUrl, parseServerUrl } from './src/shared/online-server.ts';

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages subpath.
  base: './',
  plugins: [
    {
      // The build leaves this to the server, so that it does not depend on the environment.
      name: 'online-server-url',
      transformIndexHtml: {
        order: 'pre',
        handler: (html, { server }) => {
          const url = parseServerUrl(process.env.ONLINE_SERVER_URL);
          return server && url ? embedServerUrl(html, url) : html;
        },
      },
    },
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
    proxy: { '/socket.io': { target: 'http://localhost:8080', ws: true } },
  },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
