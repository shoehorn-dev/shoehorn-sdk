// Writes examples/jira-sync from the reference addon in a shoehorn-addons checkout. The addon is
// developed and tested there, against this SDK. The copy here is never edited by hand.
//
//   npm run example:pull                      the checkout next to this one
//   npm run example:pull -- ../path/to/it     another one
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exampleFiles } from './example-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const addons = resolve(process.argv[2] ?? join(root, '..', 'shoehorn-addons'));
const source = join(addons, 'jira-sync');
const target = join(root, 'examples', 'jira-sync');

if (!existsSync(join(source, 'manifest.json'))) {
  console.error(`There is no jira-sync addon in ${addons}. Pass the path of a shoehorn-addons checkout.`);
  process.exit(1);
}

// The Shoehorn this SDK is for, read from the source so the script needs no build.
const version = /SHOEHORN_VERSION = '([^']+)'/.exec(readFileSync(join(root, 'src', 'testing', 'shoehorn-version.ts'), 'utf8'))?.[1];
if (version === undefined) {
  console.error("src/testing/shoehorn-version.ts doesn't say which Shoehorn this SDK is for.");
  process.exit(1);
}

// Everything goes but what is installed: a file the addon no longer has doesn't stay behind.
if (existsSync(target)) {
  for (const entry of readdirSync(target)) {
    if (entry !== 'node_modules') rmSync(join(target, entry), { recursive: true, force: true });
  }
}
const files = exampleFiles(source, version);
for (const [path, content] of files) {
  mkdirSync(dirname(join(target, path)), { recursive: true });
  writeFileSync(join(target, path), content);
}
console.log(`examples/jira-sync now has the ${files.size} files of ${source}`);
