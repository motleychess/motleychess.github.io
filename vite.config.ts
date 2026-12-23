import { defineConfig } from 'vitest/config';
import { offline } from './tools/offline.mjs';
// Relative base, so the site works at user.github.io/motley-chess and on its own domain.
export default defineConfig({ base: './', plugins: [offline()], test: { include: ['test/**/*.test.ts'] } });
