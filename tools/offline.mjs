// Vite plugin: writes dist/sw.js with the exact files of this build and a version made from their contents.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const TEMPLATE = fileURLToPath(new URL('./sw.js', import.meta.url));
const ALSO = ['manifest.webmanifest', 'brand/icon-small.svg']; // the large icons and the link preview are left out

export function offline() {
  let out;
  return {
    name: 'motley-offline',
    apply: 'build',
    configResolved(c) { out = path.resolve(c.root, c.build.outDir); },
    writeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        const assets = readdirSync(path.join(out, 'assets')).sort().map((f) => 'assets/' + f);
        const files = ['index.html', ...assets, ...ALSO];
        for (const f of files) if (!existsSync(path.join(out, f))) throw new Error(`Offline: ${f} is not in the build`);
        const template = readFileSync(TEMPLATE, 'utf8'), hash = createHash('sha256').update(template);
        for (const f of files) hash.update(f + '\0').update(readFileSync(path.join(out, f)));
        const list = files.map((f) => (f === 'index.html' ? './' : './' + f));
        writeFileSync(path.join(out, 'sw.js'), template
          .replace("'__VERSION__'", JSON.stringify(hash.digest('hex').slice(0, 12)))
          .replace("['__FILES__']", JSON.stringify(list)));
      },
    },
  };
}
