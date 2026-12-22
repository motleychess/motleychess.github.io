import { defineConfig } from 'vitest/config';
// Relative base, so the site works at user.github.io/motley-chess and on its own domain.
export default defineConfig({ base: './', test: { include: ['test/**/*.test.ts'] } });
