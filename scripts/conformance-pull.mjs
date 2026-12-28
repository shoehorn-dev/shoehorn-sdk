// Copies the addon conformance suite from a shoehorn-platform checkout into conformance/.
// The suite is recorded there, from the real runtime. This copy is never edited by hand.
// The suite's limits.json becomes src/backend/limits.ts, the LIMITS the SDK exports.
//
//   npm run conformance:pull                      the checkout next to this one
//   npm run conformance:pull -- ../path/to/it     another one
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { suiteLock } from './conformance-lock.mjs';
import { limitsSource } from './limits-source.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const platform = resolve(process.argv[2] ?? join(root, '..', 'shoehorn-platform'));
const source = join(platform, 'internal', 'addonconformance', 'suite');
const target = join(root, 'conformance');

if (!existsSync(join(source, 'suite.lock'))) {
  console.error(`There is no conformance suite in ${source}. Pass the path of a shoehorn-platform checkout.`);
  process.exit(1);
}
const lock = readFileSync(join(source, 'suite.lock'), 'utf8').trim();
if (suiteLock(source) !== lock) {
  console.error("That suite doesn't match its own suite.lock. Record it again in shoehorn-platform first.");
  process.exit(1);
}

rmSync(target, { recursive: true, force: true });
cpSync(source, target, { recursive: true });
writeFileSync(join(root, 'src', 'backend', 'limits.ts'), limitsSource(JSON.parse(readFileSync(join(target, 'limits.json'), 'utf8'))));
console.log(`conformance/ now holds ${lock}, and src/backend/limits.ts its limits`);
