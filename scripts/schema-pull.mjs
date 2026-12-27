// Copies the addon manifest's JSON Schema from a shoehorn-platform checkout to manifest.schema.json.
// The schema is generated there, from the types Shoehorn reads a manifest into. This copy is never
// edited by hand.
//
//   npm run schema:pull                      the checkout next to this one
//   npm run schema:pull -- ../path/to/it     another one
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const platform = resolve(process.argv[2] ?? join(root, '..', 'shoehorn-platform'));
const source = join(platform, 'internal', 'marketplace', 'schema', 'addon-manifest.schema.json');

if (!existsSync(source)) {
  console.error(`There is no manifest schema at ${source}. Pass the path of a shoehorn-platform checkout.`);
  process.exit(1);
}
// LF on every machine, like the file it is copied from.
const schema = readFileSync(source, 'utf8').replaceAll('\r\n', '\n');
JSON.parse(schema);
writeFileSync(join(root, 'manifest.schema.json'), schema);
console.log(`manifest.schema.json now holds "${JSON.parse(schema).title}", ${schema.length} characters`);
