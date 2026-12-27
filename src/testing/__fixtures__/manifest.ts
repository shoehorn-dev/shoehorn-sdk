// A manifest for this repository's own tests: every scope, the hosts the tests call and the
// secrets they read. Not compiled into the package (tsconfig.json leaves __fixtures__ out).

export const manifest = {
  schemaVersion: 1,
  kind: 'addon',
  metadata: { slug: 'test-addon', name: 'Test addon', version: '0.0.1' },
  addon: {
    tier: 'scripted',
    runtime: 'quickjs',
    permissions: {
      network: [{ url: 'https://example.com/*' }, { url: 'https://api.example.com/*' }, { url: 'https://x.com/*' }],
      shoehorn: ['entities:read', 'entities:write', 'secrets:read'],
    },
    config: {
      token: { label: 'Token', type: 'secret' },
      a: { label: 'A', type: 'secret' },
      b: { label: 'B', type: 'secret' },
    },
  },
};

/** The same manifest for an addon with another slug. */
export function manifestFor(slug: string): typeof manifest {
  return { ...manifest, metadata: { ...manifest.metadata, slug } };
}

/** An answer for tests that only care that the request went out. */
export const ok = { status: 200, body: {}, headers: {} };
