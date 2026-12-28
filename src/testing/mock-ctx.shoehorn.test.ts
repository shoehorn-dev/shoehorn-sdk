import { describe, expect, it } from 'vitest';
import type { AddonContext } from '../backend/index.js';
import { createMockCtx, SHOEHORN_VERSION } from './index.js';
import { needsNewerShoehorn, validMinimum } from './shoehorn-version.js';

// Which Shoehorn the mock is, and what it does with a manifest that needs a newer one. The same
// cases as Shoehorn's own check (internal/addoncompat): a mock that decided differently would
// pass an addon that then doesn't load.

const manifest = (minShoehornVersion?: unknown): object => ({
  metadata: { slug: 'probe', version: '1.0.0', ...(minShoehornVersion === undefined ? {} : { minShoehornVersion }) },
  addon: { tier: 'scripted' },
});

describe('SHOEHORN_VERSION', () => {
  it('is a release: three numbers', () => {
    expect(SHOEHORN_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(validMinimum(SHOEHORN_VERSION)).toBe(true);
  });
});

describe('ctx.shoehorn', () => {
  it('says which Shoehorn the SDK describes, and nothing else', () => {
    const ctx: AddonContext = createMockCtx({ manifest: manifest() }).ctx;
    expect(ctx.shoehorn).toEqual({ version: SHOEHORN_VERSION });
    expect(Object.keys(ctx.shoehorn)).toEqual(['version']);
  });

  it('is another Shoehorn when the test says so', () => {
    expect(createMockCtx({ manifest: manifest(), shoehornVersion: '0.9.2' }).ctx.shoehorn.version).toBe('0.9.2');
    expect(createMockCtx({ manifest: manifest(), shoehornVersion: 'dev' }).ctx.shoehorn.version).toBe('dev');
  });

  it('is a new object for every mock', () => {
    const one = createMockCtx({ manifest: manifest() }).ctx;
    (one.shoehorn as { version: string }).version = 'changed';
    expect(createMockCtx({ manifest: manifest() }).ctx.shoehorn.version).toBe(SHOEHORN_VERSION);
  });
});

describe('a manifest that names the Shoehorn it needs', () => {
  it('runs on the Shoehorn it names, and on a newer one', () => {
    expect(() => createMockCtx({ manifest: manifest(SHOEHORN_VERSION) })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifest('0.0.1') })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifest('0.9.0'), shoehornVersion: '0.9.0' })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifest('0.9.0'), shoehornVersion: '1.0.0' })).not.toThrow();
  });

  it('is refused on an older one, as publishing would refuse it', () => {
    expect(() => createMockCtx({ manifest: manifest('99.0.0') })).toThrow(
      `createMockCtx: the manifest needs Shoehorn 99.0.0 or later, and this mock is ${SHOEHORN_VERSION}. ` +
        'Update @shoehorn-dev/addon-sdk, or pass shoehornVersion to test against a newer Shoehorn.',
    );
    expect(() => createMockCtx({ manifest: manifest('0.9.1'), shoehornVersion: '0.9.0' })).toThrow(
      'the manifest needs Shoehorn 0.9.1 or later, and this mock is 0.9.0',
    );
  });

  it("isn't refused by a Shoehorn that can't tell: a build from source", () => {
    expect(() => createMockCtx({ manifest: manifest('99.0.0'), shoehornVersion: 'dev' })).not.toThrow();
  });

  it('has to name it as three numbers', () => {
    for (const bad of ['0.9', 'v0.9.0', '0.9.0-rc.1', 'latest', '>=0.9.0', 9, ['0.9.0']]) {
      expect(() => createMockCtx({ manifest: manifest(bad) }), JSON.stringify(bad)).toThrow(
        `createMockCtx: metadata.minShoehornVersion has to be three numbers, as in 0.8.0 (got ${JSON.stringify(bad)}).`,
      );
    }
  });

  it('names none with null or an empty text, as Shoehorn reads them', () => {
    expect(() => createMockCtx({ manifest: { metadata: { slug: 'probe', minShoehornVersion: null }, addon: {} } })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifest('') })).not.toThrow();
  });
});

// The table of internal/addoncompat/compat_test.go, TestCheck.
describe('needsNewerShoehorn', () => {
  const cases: [name: string, needs: string, has: string, tooOld: boolean][] = [
    ['the same version', '0.8.0', '0.8.0', false],
    ['a newer patch runs it', '0.8.0', '0.8.3', false],
    ['a newer minor runs it', '0.8.0', '0.9.0', false],
    ['a newer major runs it', '0.8.0', '1.0.0', false],
    ["an older patch doesn't", '0.8.2', '0.8.1', true],
    ["an older minor doesn't", '0.9.0', '0.8.7', true],
    ["an older major doesn't", '1.0.0', '0.99.99', true],
    ['numbers, not text: 0.10 is after 0.9', '0.9.0', '0.10.0', false],
    ['numbers, not text: 0.9 is before 0.10', '0.10.0', '0.9.0', true],
    ['a release candidate counts as its release', '0.9.0', '0.9.0-rc.1', false],
    ["a release candidate of an older one doesn't", '0.9.0', '0.8.9-rc.1', true],
    ['build metadata is left out', '0.9.0', '0.9.0+build.5', false],
    ["a leading v on the build's version", '0.9.0', 'v0.9.1', false],
    ['a leading v on a build that is too old', '0.9.0', 'v0.8.1', true],
    ['a build from source refuses nothing', '9.0.0', 'dev', false],
    ['no version at all refuses nothing', '9.0.0', '', false],
    ["a version that isn't three numbers refuses nothing", '9.0.0', '0.8', false],
  ];
  for (const [name, needs, has, tooOld] of cases) {
    it(name, () => expect(needsNewerShoehorn(needs, has)).toBe(tooOld));
  }
});

describe('validMinimum', () => {
  it('takes three numbers and nothing else', () => {
    for (const v of ['0.8.0', '1.0.0', '0.10.12', '12.34.56', '123456.123456.123456']) expect(validMinimum(v), v).toBe(true);
    for (const v of ['', '0.8', '0.8.0.1', 'v0.8.0', '0.8.0-rc.1', '0.8.0+1', '0.8.x', ' 0.8.0', '0.8.0 ', '0.8.0\n', '1234567.0.0', '٠.٨.٠']) {
      expect(validMinimum(v), JSON.stringify(v)).toBe(false);
    }
  });
});
