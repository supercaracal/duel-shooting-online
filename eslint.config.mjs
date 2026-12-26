import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  // Legacy code is replaced step by step, so it is not linted anymore.
  globalIgnores(['assets/', 'backend/', 'dist/', 'docs/', 'frontend/', 'Gruntfile.js', '.claude/']),
  js.configs.recommended,
  tseslint.configs.strict,
);
