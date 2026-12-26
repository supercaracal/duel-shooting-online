import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages sub path.
  base: './',
  // Sounds and images are shared with the legacy version.
  server: { fs: { allow: ['../..'] } },
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
    rolldownOptions: {
      input: ['src/client/index.html', 'src/client/offline.html'],
    },
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
