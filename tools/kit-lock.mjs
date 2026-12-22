// The kit is tested and shared by every screen. This fails if any of its files change by accident.
// After a deliberate, reviewed change: node tools/kit-lock.mjs --update
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
const files = (d) => readdirSync(d).sort().flatMap((f) => (statSync(d + '/' + f).isDirectory() ? files(d + '/' + f) : [d + '/' + f]));
const now = files('kit').filter((f) => !/node_modules|\.DS_Store/.test(f)).map((f) => createHash('sha256').update(readFileSync(f, 'utf8').replace(/\r\n/g, '\n')).digest('hex') + '  ' + f).join('\n') + '\n';
if (process.argv.includes('--update')) { writeFileSync('kit.lock', now); console.log('kit.lock updated'); process.exit(); }
if (readFileSync('kit.lock', 'utf8').replace(/\r\n/g, '\n') !== now) { console.error('A file in kit/ changed. Undo it, or if it was deliberate and reviewed, run: node tools/kit-lock.mjs --update'); process.exit(1); }
