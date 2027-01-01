import { describe, it, expect } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import { manifest, manifestFor, ok } from './__fixtures__/manifest.js';
import type { AddonEntity } from '../backend/types.js';

function makeEntity(overrides: Partial<AddonEntity> = {}): AddonEntity {
  return {
    serviceId: overrides.serviceId ?? 'svc-1',
    name: overrides.name ?? 'Test Service',
    type: overrides.type ?? 'service',
    createdAt: overrides.createdAt ?? '2025-01-01T00:00:00Z',
    updatedAt: overrides.updatedAt ?? '2025-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('createMockCtx', () => {
  describe('ctx.log', () => {
    it('captures info messages', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.info('hello');
      expect(logs).toEqual([{ level: 'info', message: 'hello' }]);
    });

    it('captures warn messages', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.warn('caution');
      expect(logs).toEqual([{ level: 'warn', message: 'caution' }]);
    });

    it('captures error messages', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.error('fail');
      expect(logs).toEqual([{ level: 'error', message: 'fail' }]);
    });

    it('captures debug messages', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.debug('trace');
      expect(logs).toEqual([{ level: 'debug', message: 'trace' }]);
    });

    it('preserves order across levels', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.info('a');
      ctx.log.error('b');
      ctx.log.debug('c');
      expect(logs.map(l => l.level)).toEqual(['info', 'error', 'debug']);
    });
  });

  describe('ctx.config', () => {
    it('returns configured value', () => {
      const { ctx } = createMockCtx({ manifest, config: { key1: 'val1' } });
      expect(ctx.config.get('key1')).toBe('val1');
    });

    it('returns empty string for missing key', () => {
      const { ctx } = createMockCtx({ manifest });
      expect(ctx.config.get('missing')).toBe('');
    });
  });

  describe('ctx.secrets', () => {
    it('returns secret value', () => {
      const { ctx } = createMockCtx({ manifest, secrets: { token: 'abc' } });
      expect(ctx.secrets.get('token')).toBe('abc');
    });

    it('returns empty string for missing secret', () => {
      const { ctx } = createMockCtx({ manifest });
      expect(ctx.secrets.get('missing')).toBe('');
    });

    it('lists secret key names', () => {
      const { ctx } = createMockCtx({ manifest, secrets: { a: '1', b: '2' } });
      expect(ctx.secrets.list()).toEqual(['a', 'b']);
    });

    it('returns empty array when no secrets', () => {
      const { ctx } = createMockCtx({ manifest });
      expect(ctx.secrets.list()).toEqual([]);
    });
  });

  describe('ctx.http', () => {
    it('captures request method, url, and options', () => {
      const { ctx, httpRequests, mockHttpResponse } = createMockCtx({ manifest });
      mockHttpResponse(() => true, ok);
      ctx.http.request('GET', 'https://example.com', { headers: { 'X-Test': '1' } });
      expect(httpRequests).toHaveLength(1);
      expect(httpRequests[0]).toEqual({
        method: 'GET',
        url: 'https://example.com',
        options: { headers: { 'X-Test': '1' } },
        sent: { method: 'GET', url: 'https://example.com', headers: { 'x-test': '1' }, body: '' },
      });
    });

    it('captures what goes out: the method in upper case, header values as text', () => {
      const { ctx, httpRequests, mockHttpResponse } = createMockCtx({ manifest });
      mockHttpResponse(() => true, ok);
      ctx.http.request('post', 'https://example.com/items', {
        body: '{"n":1}',
        headers: { 'X-Attempt': 2, 'X-Dry-Run': false, 'X-Skipped': undefined },
      });
      expect(httpRequests[0].method).toBe('post');
      expect(httpRequests[0].sent).toEqual({
        method: 'POST',
        url: 'https://example.com/items',
        headers: { 'x-attempt': '2', 'x-dry-run': 'false' },
        body: '{"n":1}',
      });
    });

    it('returns matched response from mockHttpResponse', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpResponse(
        (method, url) => method === 'POST' && url.includes('/api'),
        { status: 201, body: { id: 1 }, headers: {} },
      );
      const resp = mock.ctx.http.request('POST', 'https://x.com/api');
      expect(resp.status).toBe(201);
      expect(resp.body).toEqual({ id: 1 });
    });

    it('first matching response wins', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpResponse(() => true, { status: 400, body: 'first', headers: {} });
      mock.mockHttpResponse(() => true, { status: 500, body: 'second', headers: {} });
      const resp = mock.ctx.http.request('GET', 'https://example.com/any');
      expect(resp.status).toBe(400);
    });

    it('throws when no matcher matches', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpResponse((_method, url) => url.endsWith('/known'), ok);
      expect(() => mock.ctx.http.request('GET', 'https://example.com/whatever')).toThrow(
        'no answer is registered for GET https://example.com/whatever',
      );
    });

    it('refuses a URL without a host, as Shoehorn does', () => {
      const { ctx, httpRequests } = createMockCtx({ manifest });
      expect(() => ctx.http.request('GET', '/whatever')).toThrow(
        "http request blocked: GET /whatever isn't allowed by this addon's permissions.network",
      );
      expect(httpRequests).toEqual([]);
    });
  });

  describe('ctx.entities', () => {
    it('get() returns entity by serviceId', () => {
      const e = makeEntity({ serviceId: 'svc-1' });
      const { ctx } = createMockCtx({ manifest, entities: [e] });
      expect(ctx.entities.get('svc-1')).toEqual({ entity: e });
    });

    it('list() returns all entities when no filter', () => {
      const entities = [makeEntity({ serviceId: 'a' }), makeEntity({ serviceId: 'b' })];
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list();
      expect(result.entities).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('list() filters by type', () => {
      const entities = [
        makeEntity({ serviceId: 'a', type: 'service' }),
        makeEntity({ serviceId: 'b', type: 'library' }),
      ];
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list({ type: 'library' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('b');
      expect(result.total).toBe(1);
    });

    it('list() filters by lifecycle', () => {
      const entities = [
        makeEntity({ serviceId: 'a', lifecycle: 'production' }),
        makeEntity({ serviceId: 'b', lifecycle: 'deprecated' }),
      ];
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list({ lifecycle: 'production' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('a');
    });

    it('list() filters by owner', () => {
      const entities = [
        makeEntity({ serviceId: 'a', owner: 'team-a' }),
        makeEntity({ serviceId: 'b', owner: 'team-b' }),
      ];
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list({ owner: 'team-b' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('b');
    });

    it('list() combines multiple filters', () => {
      const entities = [
        makeEntity({ serviceId: 'a', type: 'service', owner: 'team-a', lifecycle: 'production' }),
        makeEntity({ serviceId: 'b', type: 'service', owner: 'team-b', lifecycle: 'production' }),
        makeEntity({ serviceId: 'c', type: 'library', owner: 'team-a', lifecycle: 'production' }),
        makeEntity({ serviceId: 'd', type: 'service', owner: 'team-a', lifecycle: 'deprecated' }),
      ];
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list({ type: 'service', owner: 'team-a', lifecycle: 'production' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('a');
    });

    it('list() respects offset and limit', () => {
      const entities = Array.from({ length: 10 }, (_, i) =>
        makeEntity({ serviceId: `svc-${i}` }),
      );
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list({ offset: 2, limit: 3 });
      expect(result.entities).toHaveLength(3);
      expect(result.entities[0].serviceId).toBe('svc-2');
      expect(result.total).toBe(10); // total is pre-pagination
    });

    it('list() defaults to limit 50 and offset 0', () => {
      const entities = Array.from({ length: 60 }, (_, i) =>
        makeEntity({ serviceId: `svc-${i}` }),
      );
      const { ctx } = createMockCtx({ manifest, entities });
      const result = ctx.entities.list();
      expect(result.entities).toHaveLength(50);
      expect(result.total).toBe(60);
    });

    it('upsert() inserts new entity with timestamps', () => {
      const { ctx } = createMockCtx({ manifest });
      const result = ctx.entities.upsert({
        serviceId: 'test-addon:new-1',
        name: 'New',
        type: 'service',
      });
      expect(result.status).toBe('created');
      expect(result.entity.serviceId).toBe('test-addon:new-1');
      expect(result.entity.createdAt).toBeTruthy();
      expect(result.entity.updatedAt).toBeTruthy();
      expect(ctx.entities.list().total).toBe(1);
    });

    it('upsert() updates existing entity by serviceId', () => {
      const { ctx } = createMockCtx({ manifest,
        entities: [makeEntity({ serviceId: 'test-addon:svc-1', name: 'Old' })],
      });
      ctx.entities.upsert({ serviceId: 'test-addon:svc-1', name: 'New', type: 'service' });
      expect(ctx.entities.list().total).toBe(1);
      expect(ctx.entities.get('test-addon:svc-1').entity?.name).toBe('New');
    });

    it('delete() removes entity', () => {
      const { ctx } = createMockCtx({ manifest,
        entities: [makeEntity({ serviceId: 'test-addon:svc-1' })],
      });
      const result = ctx.entities.delete('test-addon:svc-1');
      expect(result.status).toBe('deleted');
      expect(ctx.entities.list().total).toBe(0);
    });

    it('delete() throws for missing entity', () => {
      const { ctx } = createMockCtx({ manifest });
      expect(() => ctx.entities.delete('nonexistent')).toThrow('delete entity failed: entity not found: nonexistent');
    });

    it("leaves someone else's entity alone: it reads it and can't change or delete it", () => {
      const { ctx } = createMockCtx({ manifest, entities: [makeEntity({ serviceId: 'payments-api', name: 'Payments' })] });
      expect(ctx.entities.get('payments-api').entity?.name).toBe('Payments');
      expect(() => ctx.entities.delete('payments-api')).toThrow(
        'delete entity failed: entity "payments-api" is not owned by this addon and cannot be deleted',
      );
      expect(() => ctx.entities.upsert({ serviceId: 'payments-api', name: 'Mine', type: 'service' })).toThrow(
        'entity serviceId "payments-api" must start with "test-addon:", as in "test-addon:item-1"',
      );
      expect(ctx.entities.list().total).toBe(1);
    });

    it('refuses an id another writer took, when the seed says it is not the addon\'s own', () => {
      const { ctx } = createMockCtx({ manifest,
        entities: [{ serviceId: 'test-addon:taken', name: 'Taken', type: 'service', own: false }],
      });
      const mine = { serviceId: 'test-addon:taken', name: 'Mine', type: 'service' as const };
      const refused = 'upsert entity failed: entity "test-addon:taken" already exists from a different source and cannot be modified by this addon';
      expect(() => ctx.entities.upsert(mine)).toThrow(refused);
      expect(ctx.entities.upsertMany([mine])).toEqual({
        created: 0, updated: 0, unchanged: 0,
        failed: [{ index: 0, serviceId: 'test-addon:taken', code: 'PERMISSION_DENIED', error: refused }],
      });
      expect(() => ctx.entities.delete('test-addon:taken')).toThrow('is not owned by this addon');
      expect(ctx.entities.get('test-addon:taken').entity).toMatchObject({ name: 'Taken' });
      expect(ctx.entities.get('test-addon:taken').entity).not.toHaveProperty('own');
    });
  });

  describe('ctx.addon', () => {
    it('is what the manifest says', () => {
      const { ctx } = createMockCtx({ manifest });
      expect(ctx.addon).toEqual({ id: 'test-addon', version: '0.0.1', tier: 'scripted' });
    });

    it('follows the slug of the manifest it was given', () => {
      const { ctx } = createMockCtx({ manifest: manifestFor('my-addon') });
      expect(ctx.addon).toEqual({ id: 'my-addon', version: '0.0.1', tier: 'scripted' });
    });
  });

  describe('operation capture', () => {
    it('records all entity operations in order', () => {
      const { ctx, entityOps } = createMockCtx({ manifest, entities: [makeEntity({ serviceId: 'test-addon:svc-1' })] });
      ctx.entities.get('test-addon:svc-1');
      ctx.entities.list();
      ctx.entities.upsert({ serviceId: 'test-addon:svc-2', name: 'X', type: 'api' });
      ctx.entities.delete('test-addon:svc-1');
      expect(entityOps.map(o => o.op)).toEqual(['get', 'list', 'upsert', 'delete']);
    });
  });

  // Phase 5.1: structured logging fields
  describe('structured logging fields', () => {
    it('captures optional fields on log calls', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.info('sync done', { synced: 10, total: 50 });
      expect(logs[0]).toEqual({
        level: 'info',
        message: 'sync done',
        fields: { synced: 10, total: 50 },
      });
    });

    it('works without fields (backward compatible)', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.info('hello');
      expect(logs[0].level).toBe('info');
      expect(logs[0].message).toBe('hello');
    });

    it('all log levels support fields', () => {
      const { ctx, logs } = createMockCtx({ manifest });
      ctx.log.warn('w', { a: 1 });
      ctx.log.error('e', { b: 2 });
      ctx.log.debug('d', { c: 3 });
      expect(logs[0]).toMatchObject({ level: 'warn', fields: { a: 1 } });
      expect(logs[1]).toMatchObject({ level: 'error', fields: { b: 2 } });
      expect(logs[2]).toMatchObject({ level: 'debug', fields: { c: 3 } });
    });
  });

  // Phase 6.1: preserve createdAt on upsert update
  describe('upsert preserves createdAt', () => {
    it('keeps original createdAt when updating existing entity', () => {
      const original = makeEntity({ serviceId: 'test-addon:svc-1', createdAt: '2024-01-01T00:00:00Z' });
      const { ctx } = createMockCtx({ manifest, entities: [original] });
      ctx.entities.upsert({ serviceId: 'test-addon:svc-1', name: 'Updated', type: 'service' });
      const { entity } = ctx.entities.get('test-addon:svc-1');
      expect(entity?.createdAt).toBe('2024-01-01T00:00:00Z');
      expect(entity?.name).toBe('Updated');
    });
  });

  // Phase 6.2: reset helper
  describe('reset()', () => {
    it('clears logs, httpRequests, and entityOps', () => {
      const mock = createMockCtx({ manifest, entities: [makeEntity()] });
      mock.mockHttpResponse(() => true, ok);
      mock.ctx.log.info('test');
      mock.ctx.http.request('GET', 'https://example.com/');
      mock.ctx.entities.get('svc-1');
      expect(mock.logs).toHaveLength(1);
      expect(mock.httpRequests).toHaveLength(1);
      expect(mock.entityOps).toHaveLength(1);

      mock.reset();
      expect(mock.logs).toHaveLength(0);
      expect(mock.httpRequests).toHaveLength(0);
      expect(mock.entityOps).toHaveLength(0);
    });
  });

  // Phase 4.3: mockHttpError
  describe('mockHttpError', () => {
    it('causes http.request to throw', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpError(() => true, new Error('timeout'));
      expect(() => mock.ctx.http.request('GET', 'https://example.com/')).toThrow('timeout');
    });

    it('only throws when matcher matches', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpError((_m, url) => url === 'https://example.com/fail', new Error('boom'));
      mock.mockHttpResponse(() => true, ok);
      // Non-matching request should work fine
      const resp = mock.ctx.http.request('GET', 'https://example.com/ok');
      expect(resp.status).toBe(200);
      // Matching request should throw
      expect(() => mock.ctx.http.request('GET', 'https://example.com/fail')).toThrow('boom');
    });
  });

  describe('resetAll()', () => {
    it('clears all captured operations', () => {
      const mock = createMockCtx({ manifest, entities: [makeEntity()] });
      mock.mockHttpResponse(() => true, ok);
      mock.ctx.log.info('test');
      mock.ctx.http.request('GET', 'https://example.com/');
      mock.ctx.entities.get('svc-1');
      mock.ctx.state.set('k', 'v');

      mock.resetAll();

      expect(mock.logs).toHaveLength(0);
      expect(mock.httpRequests).toHaveLength(0);
      expect(mock.entityOps).toHaveLength(0);
      expect(mock.stateOps).toHaveLength(0);
    });

    it('clears matchers, so a request has no answer after resetAll', () => {
      const mock = createMockCtx({ manifest });
      mock.mockHttpResponse(() => true, { status: 999, body: 'x', headers: {} });

      mock.resetAll();

      expect(() => mock.ctx.http.request('GET', 'https://example.com/')).toThrow('no answer is registered');
    });

    it('clears entity store', () => {
      const mock = createMockCtx({ manifest,
        entities: [makeEntity({ serviceId: 'svc-1' })],
      });
      mock.resetAll();
      expect(mock.ctx.entities.list().total).toBe(0);
    });

    it('differs from reset() which preserves stores and matchers', () => {
      const mock = createMockCtx({ manifest, state: { k: 'v' } });
      mock.mockHttpResponse(() => true, { status: 418, body: 'teapot', headers: {} });

      mock.reset();

      // Stores should still be intact after reset()
      expect(mock.ctx.state.get('k')).toBe('v');
      // Matchers should still be intact after reset()
      const resp = mock.ctx.http.request('GET', 'https://example.com/');
      expect(resp.status).toBe(418);
    });
  });

  describe('defensive guards', () => {
    it('survives config: null without crashing', () => {
      const { ctx } = createMockCtx({ manifest, config: null as any });
      expect(ctx.config.get('anything')).toBe('');
    });

    it('survives secrets: null without crashing', () => {
      const { ctx } = createMockCtx({ manifest, secrets: null as any });
      expect(ctx.secrets.get('anything')).toBe('');
      expect(ctx.secrets.list()).toEqual([]);
    });
  });

  // The platform has the same list in its own tests (ctx_contract_test.go).
  it('has exactly the features Shoehorn has', () => {
    const { ctx } = createMockCtx({ manifest });
    expect(Object.keys(ctx).sort()).toEqual(['addon', 'config', 'docs', 'entities', 'http', 'log', 'secrets', 'shoehorn', 'state']);
  });
});
