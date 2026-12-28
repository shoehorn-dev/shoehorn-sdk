import { describe, it, expect } from 'vitest';
import { createMockCtx, sandboxGlobals } from './index.js';
import { manifest, manifestFor } from './__fixtures__/manifest.js';

// The same answers as Shoehorn gives: internal/addons/return_shapes_test.go in the platform.

const a = { serviceId: 'probe-addon:a', name: 'A', type: 'service' as const };

describe('entity answers', () => {
  it('list() that finds nothing is empty, not missing', () => {
    expect(createMockCtx({ manifest }).ctx.entities.list({ type: 'api' })).toEqual({ entities: [], total: 0 });
  });

  it('get() of a missing entity gives null', () => {
    expect(createMockCtx({ manifest }).ctx.entities.get('nope')).toEqual({ entity: null });
  });

  it('upsert() says created, unchanged or updated', () => {
    const { ctx } = createMockCtx({ manifest: manifestFor('probe-addon') });
    const first = ctx.entities.upsert(a);
    const same = ctx.entities.upsert({ ...a, tier: '', tags: [] });
    expect([first.status, same.status, ctx.entities.upsert({ ...a, name: 'B' }).status])
      .toEqual(['created', 'unchanged', 'updated']);
    expect(same.entity).toEqual(first.entity);
  });
});

describe('HTTP response headers', () => {
  it('are lower-cased, and the spelling from before 0.8.0 answers without being listed', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 200, body: null, headers: { 'Retry-After': '5', ETag: '"v1"', link: 'x' } });
    const { headers } = mock.ctx.http.request('GET', 'https://api.example.com/x');
    expect(Object.keys(headers)).toEqual(['retry-after', 'etag', 'link']);
    expect([headers['retry-after'], headers['Retry-After'], headers['Etag'], headers['Link']]).toEqual(['5', '5', '"v1"', 'x']);
    expect(JSON.stringify(headers)).not.toContain('Retry-After');
  });
});

describe('ctx.secrets', () => {
  it.each(['', 'a/b', 'a\\b', '..', 'a\nb', 'k'.repeat(129)])('refuses the key %j', key => {
    expect(() => createMockCtx({ manifest }).ctx.secrets.get(key)).toThrow(/secret key/);
  });
});

describe('sandboxGlobals', () => {
  const { btoa, atob } = sandboxGlobals;

  it.each([
    ['user:pass', 'dXNlcjpwYXNz'],
    ['é😀', 'w6nwn5iA'],
    ['\u0000user\u0000pass', 'AHVzZXIAcGFzcw=='],
    ['', ''],
  ])('btoa(%j) is Base64 of the UTF-8 bytes, and atob undoes it', (text, encoded) => {
    expect(btoa(text)).toBe(encoded);
    expect(atob(encoded)).toBe(text);
    expect(atob(` ${encoded.replace(/=+$/, '')}\n`)).toBe(text);
  });

  it('encodes text longer than one call can take as arguments', () => {
    const long = 'é'.repeat(200_000);
    expect(atob(btoa(long))).toBe(long);
  });

  it.each(['a*b', 'a', 'YQ=', 'YQ==YQ=='])('atob(%j) throws', text => {
    expect(() => atob(text)).toThrow("atob: that isn't Base64");
  });

  it('atob throws on bytes that are no text', () => {
    expect(() => atob('/w==')).toThrow("atob: the decoded bytes aren't UTF-8 text");
  });
});
