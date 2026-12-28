// What examples/jira-sync is made of: the reference addon in shoehorn-addons, file for file, with its
// SDK dependency turned from the checkout next to it into the release range. The pull script
// writes these, and a test compares them, so the example here is never a second version of the
// addon.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The SDK's name, and the range an addon written for this SDK's Shoehorn depends on. */
export const SDK_PACKAGE = '@shoehorn-dev/addon-sdk';

/**
 * `^0.8.0` for Shoehorn 0.8.x: the SDK's versions follow Shoehorn's. The rest is npm's way to
 * install a JSR package under its own name, so imports and paths don't carry JSR's.
 */
export function sdkRange(shoehornVersion) {
  const [major, minor] = shoehornVersion.split('.');
  return `npm:@jsr/shoehorn-dev__addon-sdk@^${major}.${minor}.0`;
}

/** Never part of the example: what is installed, built or measured, and files that invite a secret. */
const LEFT_OUT = new Set(['node_modules', 'dist', 'coverage', 'package-lock.json', '.env', '.env.example']);

/** What the example's own .gitignore holds. */
export const EXAMPLE_GITIGNORE = 'node_modules/\ndist/\ncoverage/\n';

/** Where npm, and older pnpm and Yarn, find the packages of JSR. */
export const EXAMPLE_NPMRC = '@jsr:registry=https://npm.jsr.io\n';

function filesUnder(dir, prefix = '') {
  const files = [];
  for (const entry of readdirSync(join(dir, prefix), { withFileTypes: true })) {
    if (LEFT_OUT.has(entry.name)) continue;
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...filesUnder(dir, path));
    else files.push(path);
  }
  return files.sort();
}

/** package.json as the example has it: the same file, with the SDK from JSR. */
function withReleasedSdk(text, shoehornVersion) {
  const pkg = JSON.parse(text);
  for (const group of ['dependencies', 'devDependencies']) {
    if (pkg[group]?.[SDK_PACKAGE] !== undefined) pkg[group][SDK_PACKAGE] = sdkRange(shoehornVersion);
  }
  return JSON.stringify(pkg, null, 2) + '\n';
}

/**
 * The example's files as path -> content, built from the addon in `source`. Text files get LF
 * line endings, so a checkout on Windows compares equal.
 */
export function exampleFiles(source, shoehornVersion) {
  const files = new Map();
  for (const path of filesUnder(source)) {
    if (path === '.gitignore' || path === '.npmrc') continue;
    const text = readFileSync(join(source, path), 'utf8').replaceAll('\r\n', '\n');
    files.set(path, path === 'package.json' ? withReleasedSdk(text, shoehornVersion) : text);
  }
  files.set('.gitignore', EXAMPLE_GITIGNORE);
  files.set('.npmrc', EXAMPLE_NPMRC);
  return new Map([...files].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** The files the example has now, the same way. */
export function currentFiles(example) {
  const files = new Map();
  if (!existsSync(example)) return files;
  for (const path of filesUnder(example)) {
    files.set(path, readFileSync(join(example, path), 'utf8').replaceAll('\r\n', '\n'));
  }
  return files;
}
