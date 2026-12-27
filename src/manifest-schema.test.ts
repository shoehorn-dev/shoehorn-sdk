import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { manifest as fixture } from './testing/__fixtures__/manifest.js';

// manifest.schema.json is a copy of the schema Shoehorn generates from the types it reads a manifest
// into (npm run schema:pull). Shoehorn's own tests hold it to what publishing accepts. These check
// that the package ships it where the README says, and that the manifests in this repository use
// only fields it knows.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

interface Schema {
  $schema?: string;
  title?: string;
  type?: string;
  properties?: Record<string, Schema>;
  items?: Schema;
  additionalProperties?: Schema | boolean;
}

const schema = JSON.parse(read('manifest.schema.json')) as Schema;

/** Every place in `value` the schema has no field for, as a dotted path. */
function unknownFields(value: unknown, at: Schema, path = ''): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((entry, i) => (at.items ? unknownFields(entry, at.items, `${path}[${i}]`) : []));
  }
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => {
    const here = path === '' ? key : `${path}.${key}`;
    const known = at.properties?.[key] ?? (typeof at.additionalProperties === 'object' ? at.additionalProperties : undefined);
    return known === undefined ? [here] : unknownFields(child, known, here);
  });
}

describe('manifest.schema.json', () => {
  it('is a JSON Schema for an addon manifest', () => {
    expect(schema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(schema.title).toBe('Shoehorn addon manifest');
    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties ?? {})).toEqual(['$schema', 'schemaVersion', 'kind', 'metadata', 'addon']);
    expect(schema.additionalProperties).toBe(false);
  });

  it('ships in the package, where a manifest can point at it', () => {
    const pkg = JSON.parse(read('package.json')) as { files: string[]; exports: Record<string, unknown> };
    expect(pkg.files).toContain('manifest.schema.json');
    expect(pkg.exports['./manifest.schema.json']).toBe('./manifest.schema.json');
  });

  it('knows every field the example manifest uses', () => {
    // The example is the reference addon's own manifest (example.test.ts). Its $schema is the path
    // a project has once the SDK is installed, so it leads nowhere inside this repository.
    const example = JSON.parse(read('examples/jira-sync/manifest.json')) as { $schema: string };
    expect(unknownFields(example, schema)).toEqual([]);
  });

  it("knows every field the tests' own manifest uses", () => {
    expect(unknownFields(fixture, schema)).toEqual([]);
  });

  it('finds a field that is not in it', () => {
    const typo = { kind: 'addon', addon: { permisions: {}, config: { token: { typ: 'secret' } }, permissions: { network: [{ method: [] }] } } };
    expect(unknownFields(typo, schema)).toEqual([
      'addon.permisions',
      'addon.config.token.typ',
      'addon.permissions.network[0].method',
    ]);
  });
});
