import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';
import { offline } from './tools/offline.mjs';

// Asks for the two fonts straight from the page, under the names of this build. Nothing is drawn before they are in, and
// otherwise the browser learns of them only once the style sheet has come.
const preloadFonts = (): Plugin => ({
  name: 'motley-preload-fonts',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => Object.keys(bundle ?? {}).filter((f) => f.endsWith('.woff2')).map((f) => (
      { tag: 'link', attrs: { rel: 'preload', href: './' + f, as: 'font', type: 'font/woff2', crossorigin: true }, injectTo: 'head' as const })),
  },
});

// Relative base, so the site works at user.github.io/motley-chess and on its own domain.
export default defineConfig({ base: './', plugins: [preloadFonts(), offline()], test: { include: ['test/**/*.test.ts'], testTimeout: 30_000 } }); // 5 s is too little while browser tests run beside
