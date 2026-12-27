// What a developer's own tests do with the mock that would go wrong without a word: shared
// references, fixtures changed behind their back, state that leaks from one test to the next.
// Whether the mock answers as Shoehorn does is another question, and the conformance suite
// answers it (conformance.test.ts): these tests run no Shoehorn.

import { describe, it, expect } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import { manifest } from './__fixtures__/manifest.js';
import { h, esc } from '../frontend/html.js';
import { wrapVanillaComponent } from '../frontend/component.js';
import type { AddonEntity } from '../backend/types.js';

// A host the test manifest allows.
const API = 'https://api.example.com';

// ---------------------------------------------------------------------------
// resetAll() must not mutate the caller's seed data
// ---------------------------------------------------------------------------

describe('resetAll does not mutate caller fixtures', () => {
  it('does not wipe the original entities array', () => {
    const fixtures = [makeEntity('a'), makeEntity('b')];
    const mock = createMockCtx({ manifest, entities: fixtures });
    mock.resetAll();
    // Developer's fixture array must be untouched
    expect(fixtures).toHaveLength(2);
    expect(fixtures[0].serviceId).toBe('a');
  });

  it('entity upserts do not leak into the original array', () => {
    const fixtures = [makeEntity('a')];
    const mock = createMockCtx({ manifest, entities: fixtures });
    mock.ctx.entities.upsert({ serviceId: 'test-addon:b', name: 'b', type: 'service' });
    // The internal store grew, but the original fixtures should not
    expect(fixtures).toHaveLength(1);
  });

  it('entity deletes do not shrink the original array', () => {
    // An addon deletes only its own entities: the ones whose id starts with its slug.
    const fixtures = [makeEntity('test-addon:a'), makeEntity('test-addon:b')];
    const mock = createMockCtx({ manifest, entities: fixtures });
    mock.ctx.entities.delete('test-addon:a');
    // Original array is not mutated
    expect(fixtures).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// HTTP mock response isolation
// ---------------------------------------------------------------------------

describe('HTTP mock response isolation', () => {
  it('mutating a response body does not affect subsequent calls', () => {
    const { ctx, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse(
      (m, u) => u === `${API}/items`,
      { status: 200, body: { items: [] }, headers: {} },
    );

    const resp1 = ctx.http.request<{ items: string[] }>('GET', `${API}/items`);
    resp1.body.items.push('added-by-addon');

    const resp2 = ctx.http.request<{ items: string[] }>('GET', `${API}/items`);
    // Must be a fresh copy, not the mutated one
    expect(resp2.body.items).toEqual([]);
  });

  it('each call returns an independent object', () => {
    const { ctx, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse(() => true, { status: 200, body: { x: 1 }, headers: {} });

    const a = ctx.http.request('GET', `${API}/a`);
    const b = ctx.http.request('GET', `${API}/b`);
    expect(a).not.toBe(b);
    expect(a.body).not.toBe(b.body);
  });
});

// ---------------------------------------------------------------------------
// Entity store reference isolation
// ---------------------------------------------------------------------------

describe('entity store reference isolation', () => {
  it('mutating entity from get() does not corrupt the store', () => {
    const { ctx } = createMockCtx({ manifest, entities: [makeEntity('svc')] });

    const { entity } = ctx.entities.get('svc');
    entity!.name = 'MUTATED';

    const { entity: fresh } = ctx.entities.get('svc');
    expect(fresh?.name).toBe('svc'); // original name, not mutated
  });

  it('mutating entity from upsert() does not corrupt the store', () => {
    const { ctx } = createMockCtx({ manifest });
    const { entity } = ctx.entities.upsert({
      serviceId: 'test-addon:svc', name: 'original', type: 'service',
    });
    entity.name = 'MUTATED';

    const { entity: fresh } = ctx.entities.get('test-addon:svc');
    expect(fresh?.name).toBe('original');
  });

  it('list returns copies that do not affect the store', () => {
    const { ctx } = createMockCtx({ manifest, entities: [makeEntity('a')] });
    const { entities } = ctx.entities.list();
    entities[0].name = 'MUTATED';

    const { entities: fresh } = ctx.entities.list();
    expect(fresh[0].name).toBe('a');
  });
});

// ---------------------------------------------------------------------------
// Matcher shadowing — catch-all blocks specific matchers
// ---------------------------------------------------------------------------

describe('HTTP matcher ordering', () => {
  it('first-registered catch-all shadows later specific matchers', () => {
    const { ctx, mockHttpResponse } = createMockCtx({ manifest });
    // Dev registers catch-all first
    mockHttpResponse(() => true, { status: 200, body: 'default', headers: {} });
    // Then tries to override for a specific URL
    mockHttpResponse((_m, u) => u === `${API}/special`, { status: 200, body: 'special', headers: {} });

    const resp = ctx.http.request('GET', `${API}/special`);
    // The catch-all wins — specific matcher never reached
    expect(resp.body).toBe('default');
  });

  it('specific matchers work when registered before catch-all', () => {
    const { ctx, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse((_m, u) => u === `${API}/special`, { status: 200, body: 'special', headers: {} });
    mockHttpResponse(() => true, { status: 200, body: 'default', headers: {} });

    expect(ctx.http.request('GET', `${API}/special`).body).toBe('special');
    expect(ctx.http.request('GET', `${API}/other`).body).toBe('default');
  });

  it('reset() preserves matchers, resetAll() clears them', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 201, body: 'custom', headers: {} });

    mock.reset();
    expect(mock.ctx.http.request('GET', `${API}/x`).status).toBe(201);

    mock.resetAll();
    expect(() => mock.ctx.http.request('GET', `${API}/x`)).toThrow('no answer is registered for GET https://api.example.com/x');
  });
});

// ---------------------------------------------------------------------------
// h() children XSS footgun
// ---------------------------------------------------------------------------

describe('h() children are NOT auto-escaped (footgun)', () => {
  it('raw user input in children passes through unescaped', () => {
    const userInput = '<img onerror="alert(1)">';
    const html = h('div', null, userInput);
    // Children are NOT escaped by h() — this is by design but is a footgun.
    // Developers MUST call esc() themselves.
    expect(html).toContain('<img onerror="alert(1)">');
  });

  it('esc() in children prevents XSS', () => {
    const userInput = '<img onerror="alert(1)">';
    const html = h('div', null, esc(userInput));
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
  });
});

// ---------------------------------------------------------------------------
// Component prop updates (static after mount)
// ---------------------------------------------------------------------------

describe('wrapVanillaComponent prop behavior', () => {
  it('factory receives props at mount time only (no re-render)', () => {
    const receivedProps: Record<string, unknown>[] = [];

    const comp = wrapVanillaComponent(({ props }) => {
      receivedProps.push({ ...props });
      return { destroy() {} };
    });

    const anchor = document.createComment('');
    document.body.appendChild(anchor);

    // Mount with initial props
    const teardown = (comp as any)(anchor, { entityId: 'v1' });
    expect(receivedProps).toHaveLength(1);
    expect(receivedProps[0].entityId).toBe('v1');

    // Svelte would update props on the proxy, but the factory isn't re-called.
    // There's no update mechanism — the component is static after mount.
    // This is a known limitation developers should be aware of.
    teardown();
  });
});

// ---------------------------------------------------------------------------
// Mock context multi-step workflows
// ---------------------------------------------------------------------------

describe('realistic addon test workflow', () => {
  it('sync function: fetch → upsert → log pattern', () => {
    const { ctx, logs, httpRequests, entityOps, mockHttpResponse } = createMockCtx({ manifest,
      config: { baseUrl: 'https://api.example.com' },
      secrets: { token: 'test-token' },
    });
    mockHttpResponse(
      (m, u) => m === 'GET' && u.includes('/services'),
      {
        status: 200,
        body: [{ id: 'svc-1', name: 'Payment API' }],
        headers: {},
      },
    );

    // Simulate a sync function
    const baseUrl = ctx.config.get('baseUrl');
    const token = ctx.secrets.get('token');
    const resp = ctx.http.request<Array<{ id: string; name: string }>>(
      'GET',
      `${baseUrl}/services`,
      { headers: { Authorization: `Bearer ${token}` } },
    );

    for (const svc of resp.body) {
      ctx.entities.upsert({
        serviceId: `${ctx.addon.id}:${svc.id}`,
        name: svc.name,
        type: 'service',
      });
    }
    ctx.log.info('sync complete', { count: resp.body.length });

    // Assertions a developer would write
    expect(httpRequests).toHaveLength(1);
    expect(httpRequests[0].options?.headers?.Authorization).toBe('Bearer test-token');
    expect(entityOps).toHaveLength(1);
    expect(entityOps[0].op).toBe('upsert');
    expect(logs[0]).toEqual({
      level: 'info',
      message: 'sync complete',
      fields: { count: 1 },
    });
    expect(ctx.entities.get('test-addon:svc-1').entity?.name).toBe('Payment API');
  });

  it('error handling: HTTP failure captured before throw', () => {
    const { ctx, httpRequests, mockHttpError } = createMockCtx({ manifest });
    mockHttpError(
      (_m, u) => u.includes('/flaky'),
      new Error('network timeout'),
    );

    expect(() => ctx.http.request('GET', `${API}/flaky`)).toThrow('network timeout');
    // Request was still captured despite the throw
    expect(httpRequests).toHaveLength(1);
    expect(httpRequests[0].url).toBe(`${API}/flaky`);
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeEntity(id: string): AddonEntity {
  return {
    serviceId: id,
    name: id,
    type: 'service',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };
}
