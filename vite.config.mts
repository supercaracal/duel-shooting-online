import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages sub path.
  base: './',
  plugins: [
    {
      name: 'include-manual',
      transformIndexHtml: (html) =>
        html.replace('<!-- manual -->', () => readFileSync('src/client/manual.html', 'utf8')),
    },
  ],
  server: {
    // Sounds and images are shared with the legacy version.
    fs: { allow: ['../..'] },
    // The online mode needs the game server: npm run dev:server
    proxy: { '/socket.io': { target: 'http://localhost:8080', ws: true } },
  },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    rolldownOptions: {
      input: ['src/client/index.html', 'src/client/offline.html', 'src/client/online.html'],
    },
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
