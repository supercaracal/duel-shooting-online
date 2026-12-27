import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

/** The online mode needs a server, so it is left out where only files are hosted. */
const isStatic = process.env.STATIC_HOSTING === 'true';

const MODES = [
  { page: 'index.html', name: 'Demo' },
  { page: 'offline.html', name: 'Offline' },
  { page: 'training.html', name: 'Training' },
  ...(isStatic ? [] : [{ page: 'online.html', name: 'Online' }]),
];

/** Links to all modes but the current one, which is plain text. */
function createModeLinks(current: string): string {
  const items = MODES.map(({ page, name }) =>
    page === current
      ? `<span aria-current="page">${name}</span>`
      : `<a href="./${page}">${name}</a>`,
  );
  return `<nav id="modes" aria-label="Modes">${items.join(' ')}</nav>`;
}

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages subpath.
  base: './',
  plugins: [
    {
      name: 'mode-links',
      transformIndexHtml: (html, { filename }) =>
        html.replace('<!-- modes -->', () => createModeLinks(basename(filename))),
    },
    {
      name: 'include-manual',
      transformIndexHtml: {
        // Runs before Vite resolves the URLs, so that the images in the manual are bundled too.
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
    rolldownOptions: {
      // The build resolves relative paths from the working directory, but the development server
      // resolves them from the root.
      input: MODES.map(({ page }) => resolve('src/client', page)),
    },
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
