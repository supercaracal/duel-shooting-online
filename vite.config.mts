import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src/client',
  // Relative URLs work both at "/" and under the GitHub Pages sub path.
  base: './',
  build: {
    outDir: '../../dist/client',
    emptyOutDir: true,
  },
  test: {
    root: '.',
    include: ['src/**/*.test.ts'],
  },
});
