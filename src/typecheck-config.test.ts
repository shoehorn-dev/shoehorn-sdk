// @vitest-environment node
//
// The SDK's product is its types, and its tests are where those types are used as an addon uses
// them. `npm run check` left every test file out and vitest doesn't check types, so nineteen type
// errors sat in four test files and no step saw them (the configuration review of 0.8.0, CFG-8).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function filesOf(tsconfig: string): string[] {
  const read = ts.readConfigFile(join(root, tsconfig), ts.sys.readFile);
  if (read.error) throw new Error(ts.flattenDiagnosticMessageText(read.error.messageText, '\n'));
  return ts
    .parseJsonConfigFileContent(read.config, ts.sys, root)
    .fileNames.map(f => resolve(f).slice(resolve(root).length + 1).replaceAll('\\', '/'));
}

// Every file of this repository that is the SDK's own: not what is installed, built, or copied in
// from another repository (the example addon and the conformance suite have their own checks).
// A folder that is left out is never entered: node_modules is large and can hold links.
function onDisk(dir = ''): string[] {
  const notOurs = new Set(['node_modules', 'dist', 'coverage', 'examples', 'conformance', '.git']);
  const found: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir === '' ? entry.name : `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (!notOurs.has(entry.name)) found.push(...onDisk(path));
    } else if (entry.isFile()) {
      found.push(path);
    }
  }
  return found;
}

describe('npm run check', () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as {
    scripts: Record<string, string>;
    devDependencies: Record<string, string>;
  };

  it('type-checks what ships, and then the tests and the scripts', () => {
    expect(pkg.scripts.check).toBe('tsc --noEmit && tsc -p tsconfig.test.json');
  });

  it('builds the package without its tests', () => {
    const built = filesOf('tsconfig.json');
    expect(built).toContain('src/backend/index.ts');
    expect(built.filter(f => f.includes('.test.') || f.includes('__fixtures__'))).toEqual([]);
  });

  // Read from disk, not from a list: a test file in a new place is the case this is for.
  it('has every test file and every script in the second project', () => {
    const checked = new Set(filesOf('tsconfig.test.json'));
    const mine = onDisk().filter(f => f.endsWith('.test.ts') || f.includes('/__fixtures__/') || /^scripts\/[^/]+\.mjs$/.test(f));
    // The walk found what it is for, so an empty list can't pass for "all checked".
    expect(mine).toContain('src/typecheck-config.test.ts');
    expect(mine).toContain('src/testing/__fixtures__/manifest.ts');
    expect(mine).toContain('scripts/release-meta.mjs');
    expect(mine.filter(f => !checked.has(f)), 'never type-checked').toEqual([]);
    expect([...checked].filter(f => f.startsWith('dist/') || f.startsWith('examples/') || f.includes('node_modules'))).toEqual([]);
  });

  it('names the Node types the tests need, and does not lean on another package to bring them', () => {
    expect(pkg.devDependencies['@types/node']).toBeDefined();
  });
});
