// @vitest-environment node
//
// What JSR gets. It takes source, refuses a package whose modules declare globals, and names the
// files it publishes in jsr.json. `jsr publish --dry-run` in CI has the last word on the rest.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8').replaceAll('\r\n', '\n');
const pkg = JSON.parse(read('package.json')) as { name: string; version: string; license: string; files: string[]; exports: Record<string, unknown> };
const jsr = JSON.parse(read('jsr.json')) as {
  name: string;
  version: string;
  license: string;
  exports: Record<string, string>;
  publish: { include: string[]; exclude: string[] };
};
const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .map(f => f.replaceAll('\\', '/'))
  .filter(f => f.endsWith('.ts') && !f.endsWith('.test.ts') && !f.includes('__fixtures__'));

describe('jsr.json', () => {
  it("has package.json's name, version and license", () => {
    expect([jsr.name, jsr.version, jsr.license]).toEqual([pkg.name, pkg.version, pkg.license]);
  });

  it('exports the entry points package.json has, from files that exist', () => {
    const entryPoints = Object.keys(pkg.exports).filter(e => e !== '.' && !e.endsWith('.json') && !e.endsWith('.d.ts'));
    expect(entryPoints).toEqual(['./backend', './frontend', './testing']);
    expect(Object.keys(jsr.exports)).toEqual(entryPoints);
    for (const file of Object.values(jsr.exports)) expect(existsSync(join(root, file)), file).toBe(true);
  });

  // The project `shoehorn addon init` writes names these files by path.
  it('publishes the files a project reads by path, and no tests', () => {
    for (const file of ['globals.d.ts', 'manifest.schema.json', 'ADDON_GUIDE.md', 'README.md', 'LICENSE']) {
      expect(jsr.publish.include, file).toContain(file);
      expect(pkg.files, file).toContain(file);
    }
    expect(jsr.publish.include).toContain('src');
    expect(jsr.publish.exclude).toEqual(expect.arrayContaining(['src/**/*.test.ts', 'src/**/__fixtures__']));
  });

  // It named files under dist/, which a package from JSR doesn't have.
  it('has every file ADDON_GUIDE.md sends a reader to', () => {
    const named = [...read('ADDON_GUIDE.md').matchAll(/^- `([\w./-]+\.(?:ts|json))`:/gm)].map(m => m[1]!);
    expect(named.length).toBeGreaterThanOrEqual(5);
    for (const file of named) {
      expect(existsSync(join(root, file)), file).toBe(true);
      expect(jsr.publish.include.some(i => file === i || file.startsWith(`${i}/`)), `${file} isn't published`).toBe(true);
    }
  });

  it('is in the packed files, which are what the publish job sends', () => {
    expect(pkg.files).toEqual(expect.arrayContaining(['jsr.json', 'src']));
  });
});

describe('the globals of the sandbox', () => {
  it('are declared in globals.d.ts and in no module: JSR refuses a module that does', () => {
    expect(sources).toContain('backend/types.ts');
    expect(sources.filter(f => /^\s*declare (global|module)\b/m.test(read(`src/${f}`)))).toEqual([]);
    const globals = read('globals.d.ts');
    for (const name of ['const ctx: AddonContext', 'function btoa(', 'function atob(', 'function setTimeout(', 'interface Console']) {
      expect(globals, name).toContain(name);
    }
  });

  // By the package's own name, so it finds the same types wherever a registry puts them.
  it('take ctx from the backend entry point', () => {
    expect(read('globals.d.ts')).toContain(`import type { AddonContext } from '${pkg.name}/backend';`);
  });
});
