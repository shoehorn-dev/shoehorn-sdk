// @vitest-environment node
//
// People start from examples/jira-sync. It is the reference addon
// of shoehorn-addons, copied by `npm run example:pull`: one addon, developed and tested in one
// place. An earlier copy here went its own way and failed against Jira Cloud (SDK-035).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { currentFiles, EXAMPLE_GITIGNORE, EXAMPLE_NPMRC, exampleFiles, SDK_PACKAGE, sdkRange } from '../scripts/example-files.mjs';
import { SHOEHORN_VERSION } from './testing/shoehorn-version.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const example = join(root, 'examples', 'jira-sync');
const source = join(root, '..', 'shoehorn-addons', 'jira-sync');
const hasSource = existsSync(join(source, 'manifest.json'));

describe('examples/jira-sync', () => {
  it('installs this SDK from JSR under its own name, in the range for this Shoehorn', () => {
    const pkg = JSON.parse(readFileSync(join(example, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };

    expect(sdkRange(SHOEHORN_VERSION)).toBe('npm:@jsr/shoehorn-dev__addon-sdk@^0.8.0');
    expect(pkg.devDependencies[SDK_PACKAGE]).toBe(sdkRange(SHOEHORN_VERSION));
    // Without this line npm looks for @jsr packages on its own registry, and finds none.
    expect(EXAMPLE_NPMRC).toBe('@jsr:registry=https://npm.jsr.io\n');
    expect(readFileSync(join(example, '.npmrc'), 'utf8').replaceAll('\r\n', '\n')).toBe(EXAMPLE_NPMRC);
  });

  it('comes with its tests, and with nothing that invites a secret into a file', () => {
    const files = [...currentFiles(example).keys()];

    expect(files).toContain('src/index.test.ts');
    expect(files).toContain('manifest.json');
    expect(files.filter((f: string) => f.startsWith('.env'))).toEqual([]);
    expect(files).not.toContain('package-lock.json');
    expect(readFileSync(join(example, '.gitignore'), 'utf8').replaceAll('\r\n', '\n')).toBe(EXAMPLE_GITIGNORE);
  });

  it("names the schema an editor finds once it's installed", () => {
    const manifest = JSON.parse(readFileSync(join(example, 'manifest.json'), 'utf8')) as { $schema?: string };

    expect(manifest.$schema).toBe(`./node_modules/${SDK_PACKAGE}/manifest.schema.json`);
  });

  // Needs the shoehorn-addons checkout next to this one. Where it isn't there, the example can't
  // have been changed from it either.
  it.skipIf(!hasSource)('is the reference addon, file for file: run `npm run example:pull`', () => {
    const want = exampleFiles(source, SHOEHORN_VERSION);
    const got = currentFiles(example);

    expect([...got.keys()]).toEqual([...want.keys()]);
    for (const [path, content] of want) {
      expect(got.get(path), path).toBe(content);
    }
  });
});
