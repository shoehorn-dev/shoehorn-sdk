// DX fidelity tests — realistic developer workflows that silently break.
// These test mock-vs-production behavioral differences, shared references,
// and subtle interactions that would cause "tests pass, prod breaks" bugs.

import { describe, it, expect } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import { h, esc } from '../frontend/html.js';
import { wrapVanillaComponent } from '../frontend/component.js';
import type { AddonEntity } from '../backend/types.js';

// ---------------------------------------------------------------------------
// resetAll() must not mutate the caller's seed data
// ---------------------------------------------------------------------------

describe('resetAll does not mutate caller fixtures', () => {
  it('does not wipe the original entities array', () => {
    const fixtures = [makeEntity('a'), makeEntity('b')];
    const mock = createMockCtx({ entities: fixtures });
    mock.resetAll();
    // Developer's fixture array must be untouched
    expect(fixtures).toHaveLength(2);
    expect(fixtures[0].serviceId).toBe('a');
  });

  it('entity upserts do not leak into the original array', () => {
    const fixtures = [makeEntity('a')];
    const mock = createMockCtx({ entities: fixtures });
    mock.ctx.entities.upsert({ serviceId: 'b', name: 'b', type: 'service' });
    // The internal store grew, but the original fixtures should not
    expect(fixtures).toHaveLength(1);
  });

  it('entity deletes do not shrink the original array', () => {
    const fixtures = [makeEntity('a'), makeEntity('b')];
    const mock = createMockCtx({ entities: fixtures });
    mock.ctx.entities.delete('a');
    // Original array is not mutated
    expect(fixtures).toHaveLength(2);
  });
});

// ---------------------------------------------------------------------------
// HTTP mock response isolation
// ---------------------------------------------------------------------------

describe('HTTP mock response isolation', () => {
  it('mutating a response body does not affect subsequent calls', () => {
    const { ctx, mockHttpResponse } = createMockCtx();
    mockHttpResponse(
      (m, u) => u === '/items',
      { status: 200, body: { items: [] }, headers: {} },
    );

    const resp1 = ctx.http.request<{ items: string[] }>('GET', '/items');
    resp1.body.items.push('added-by-addon');

    const resp2 = ctx.http.request<{ items: string[] }>('GET', '/items');
    // Must be a fresh copy, not the mutated one
    expect(resp2.body.items).toEqual([]);
  });

  it('each call returns an independent object', () => {
    const { ctx, mockHttpResponse } = createMockCtx();
    mockHttpResponse(() => true, { status: 200, body: { x: 1 }, headers: {} });

    const a = ctx.http.request('GET', '/a');
    const b = ctx.http.request('GET', '/b');
    expect(a).not.toBe(b);
    expect(a.body).not.toBe(b.body);
  });
});

// ---------------------------------------------------------------------------
// Entity store reference isolation
// ---------------------------------------------------------------------------

describe('entity store reference isolation', () => {
  it('mutating entity from get() does not corrupt the store', () => {
    const { ctx } = createMockCtx({ entities: [makeEntity('svc')] });

    const { entity } = ctx.entities.get('svc');
    entity.name = 'MUTATED';

    const { entity: fresh } = ctx.entities.get('svc');
    expect(fresh.name).toBe('svc'); // original name, not mutated
  });

  it('mutating entity from upsert() does not corrupt the store', () => {
    const { ctx } = createMockCtx();
    const { entity } = ctx.entities.upsert({
      serviceId: 'svc', name: 'original', type: 'service',
    });
    entity.name = 'MUTATED';

    const { entity: fresh } = ctx.entities.get('svc');
    expect(fresh.name).toBe('original');
  });

  it('list returns copies that do not affect the store', () => {
    const { ctx } = createMockCtx({ entities: [makeEntity('a')] });
    const { entities } = ctx.entities.list();
    entities[0].name = 'MUTATED';

    const { entities: fresh } = ctx.entities.list();
    expect(fresh[0].name).toBe('a');
  });
});

// ---------------------------------------------------------------------------
// Cache/KV has vs get consistency
// ---------------------------------------------------------------------------

describe('cache has/get consistency with undefined', () => {
  it('set(undefined) then get returns undefined (not null)', () => {
    const { ctx } = createMockCtx();
    ctx.cache!.set('k', undefined);
    // After fix: has and get agree
    expect(ctx.cache!.has('k')).toBe(true);
    expect(ctx.cache!.get('k')).toBeUndefined();
  });

  it('falsy values round-trip correctly', () => {
    const { ctx } = createMockCtx();
    ctx.cache!.set('zero', 0);
    ctx.cache!.set('empty', '');
    ctx.cache!.set('false', false);

    expect(ctx.cache!.get('zero')).toBe(0);
    expect(ctx.cache!.get('empty')).toBe('');
    expect(ctx.cache!.get('false')).toBe(false);
  });

  it('nonexistent key returns null', () => {
    const { ctx } = createMockCtx();
    expect(ctx.cache!.get('nope')).toBeNull();
    expect(ctx.cache!.has('nope')).toBe(false);
  });
});

describe('kv has/get consistency with undefined', () => {
  it('set(undefined) then get returns undefined (not null)', () => {
    const { ctx } = createMockCtx();
    ctx.kv!.set('k', undefined);
    expect(ctx.kv!.has('k')).toBe(true);
    expect(ctx.kv!.get('k')).toBeUndefined();
  });

  it('falsy values round-trip correctly', () => {
    const { ctx } = createMockCtx();
    ctx.kv!.set('zero', 0);
    ctx.kv!.set('empty', '');
    ctx.kv!.set('false', false);

    expect(ctx.kv!.get('zero')).toBe(0);
    expect(ctx.kv!.get('empty')).toBe('');
    expect(ctx.kv!.get('false')).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Matcher shadowing — catch-all blocks specific matchers
// ---------------------------------------------------------------------------

describe('HTTP matcher ordering', () => {
  it('first-registered catch-all shadows later specific matchers', () => {
    const { ctx, mockHttpResponse } = createMockCtx();
    // Dev registers catch-all first
    mockHttpResponse(() => true, { status: 200, body: 'default', headers: {} });
    // Then tries to override for a specific URL
    mockHttpResponse((_m, u) => u === '/special', { status: 200, body: 'special', headers: {} });

    const resp = ctx.http.request('GET', '/special');
    // The catch-all wins — specific matcher never reached
    expect(resp.body).toBe('default');
  });

  it('specific matchers work when registered before catch-all', () => {
    const { ctx, mockHttpResponse } = createMockCtx();
    mockHttpResponse((_m, u) => u === '/special', { status: 200, body: 'special', headers: {} });
    mockHttpResponse(() => true, { status: 200, body: 'default', headers: {} });

    expect(ctx.http.request('GET', '/special').body).toBe('special');
    expect(ctx.http.request('GET', '/other').body).toBe('default');
  });

  it('reset() preserves matchers, resetAll() clears them', () => {
    const mock = createMockCtx();
    mock.mockHttpResponse(() => true, { status: 201, body: 'custom', headers: {} });

    mock.reset();
    expect(mock.ctx.http.request('GET', '/x').status).toBe(201);

    mock.resetAll();
    expect(mock.ctx.http.request('GET', '/x').status).toBe(200);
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
    const { ctx, logs, httpRequests, entityOps, mockHttpResponse } = createMockCtx({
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
        serviceId: svc.id,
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
    expect(ctx.entities.get('svc-1').entity.name).toBe('Payment API');
  });

  it('error handling: HTTP failure captured before throw', () => {
    const { ctx, httpRequests, mockHttpError } = createMockCtx();
    mockHttpError(
      (_m, u) => u.includes('/flaky'),
      new Error('network timeout'),
    );

    expect(() => ctx.http.request('GET', '/flaky')).toThrow('network timeout');
    // Request was still captured despite the throw
    expect(httpRequests).toHaveLength(1);
    expect(httpRequests[0].url).toBe('/flaky');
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
