import { describe, it, expect } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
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
      const { ctx, logs } = createMockCtx();
      ctx.log.info('hello');
      expect(logs).toEqual([{ level: 'info', message: 'hello' }]);
    });

    it('captures warn messages', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.warn('caution');
      expect(logs).toEqual([{ level: 'warn', message: 'caution' }]);
    });

    it('captures error messages', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.error('fail');
      expect(logs).toEqual([{ level: 'error', message: 'fail' }]);
    });

    it('captures debug messages', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.debug('trace');
      expect(logs).toEqual([{ level: 'debug', message: 'trace' }]);
    });

    it('preserves order across levels', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.info('a');
      ctx.log.error('b');
      ctx.log.debug('c');
      expect(logs.map(l => l.level)).toEqual(['info', 'error', 'debug']);
    });
  });

  describe('ctx.config', () => {
    it('returns configured value', () => {
      const { ctx } = createMockCtx({ config: { key1: 'val1' } });
      expect(ctx.config.get('key1')).toBe('val1');
    });

    it('returns empty string for missing key', () => {
      const { ctx } = createMockCtx();
      expect(ctx.config.get('missing')).toBe('');
    });
  });

  describe('ctx.secrets', () => {
    it('returns secret value', () => {
      const { ctx } = createMockCtx({ secrets: { token: 'abc' } });
      expect(ctx.secrets.get('token')).toBe('abc');
    });

    it('returns empty string for missing secret', () => {
      const { ctx } = createMockCtx();
      expect(ctx.secrets.get('missing')).toBe('');
    });

    it('lists secret key names', () => {
      const { ctx } = createMockCtx({ secrets: { a: '1', b: '2' } });
      expect(ctx.secrets.list()).toEqual(['a', 'b']);
    });

    it('returns empty array when no secrets', () => {
      const { ctx } = createMockCtx();
      expect(ctx.secrets.list()).toEqual([]);
    });
  });

  describe('ctx.http', () => {
    it('captures request method, url, and options', () => {
      const { ctx, httpRequests } = createMockCtx();
      ctx.http.request('GET', 'https://example.com', { headers: { 'X-Test': '1' } });
      expect(httpRequests).toHaveLength(1);
      expect(httpRequests[0]).toEqual({
        method: 'GET',
        url: 'https://example.com',
        options: { headers: { 'X-Test': '1' } },
      });
    });

    it('returns matched response from mockHttpResponse', () => {
      const mock = createMockCtx();
      mock.mockHttpResponse(
        (method, url) => method === 'POST' && url.includes('/api'),
        { status: 201, body: { id: 1 }, headers: {} },
      );
      const resp = mock.ctx.http.request('POST', 'https://x.com/api');
      expect(resp.status).toBe(201);
      expect(resp.body).toEqual({ id: 1 });
    });

    it('first matching response wins', () => {
      const mock = createMockCtx();
      mock.mockHttpResponse(() => true, { status: 400, body: 'first', headers: {} });
      mock.mockHttpResponse(() => true, { status: 500, body: 'second', headers: {} });
      const resp = mock.ctx.http.request('GET', '/any');
      expect(resp.status).toBe(400);
    });

    it('returns default 200 when no matcher matches', () => {
      const { ctx } = createMockCtx();
      const resp = ctx.http.request('GET', '/whatever');
      expect(resp).toEqual({ status: 200, body: {}, headers: {} });
    });
  });

  describe('ctx.entities', () => {
    it('get() returns entity by serviceId', () => {
      const e = makeEntity({ serviceId: 'svc-1' });
      const { ctx } = createMockCtx({ entities: [e] });
      expect(ctx.entities.get('svc-1')).toEqual({ entity: e });
    });

    it('get() throws for missing entity', () => {
      const { ctx } = createMockCtx();
      expect(() => ctx.entities.get('nope')).toThrow('Entity not found: nope');
    });

    it('list() returns all entities when no filter', () => {
      const entities = [makeEntity({ serviceId: 'a' }), makeEntity({ serviceId: 'b' })];
      const { ctx } = createMockCtx({ entities });
      const result = ctx.entities.list();
      expect(result.entities).toHaveLength(2);
      expect(result.total).toBe(2);
    });

    it('list() filters by type', () => {
      const entities = [
        makeEntity({ serviceId: 'a', type: 'service' }),
        makeEntity({ serviceId: 'b', type: 'library' }),
      ];
      const { ctx } = createMockCtx({ entities });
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
      const { ctx } = createMockCtx({ entities });
      const result = ctx.entities.list({ lifecycle: 'production' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('a');
    });

    it('list() filters by owner', () => {
      const entities = [
        makeEntity({ serviceId: 'a', owner: 'team-a' }),
        makeEntity({ serviceId: 'b', owner: 'team-b' }),
      ];
      const { ctx } = createMockCtx({ entities });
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
      const { ctx } = createMockCtx({ entities });
      const result = ctx.entities.list({ type: 'service', owner: 'team-a', lifecycle: 'production' });
      expect(result.entities).toHaveLength(1);
      expect(result.entities[0].serviceId).toBe('a');
    });

    it('list() respects offset and limit', () => {
      const entities = Array.from({ length: 10 }, (_, i) =>
        makeEntity({ serviceId: `svc-${i}` }),
      );
      const { ctx } = createMockCtx({ entities });
      const result = ctx.entities.list({ offset: 2, limit: 3 });
      expect(result.entities).toHaveLength(3);
      expect(result.entities[0].serviceId).toBe('svc-2');
      expect(result.total).toBe(10); // total is pre-pagination
    });

    it('list() defaults to limit 50 and offset 0', () => {
      const entities = Array.from({ length: 60 }, (_, i) =>
        makeEntity({ serviceId: `svc-${i}` }),
      );
      const { ctx } = createMockCtx({ entities });
      const result = ctx.entities.list();
      expect(result.entities).toHaveLength(50);
      expect(result.total).toBe(60);
    });

    it('upsert() inserts new entity with timestamps', () => {
      const { ctx } = createMockCtx();
      const result = ctx.entities.upsert({
        serviceId: 'new-1',
        name: 'New',
        type: 'service',
      });
      expect(result.status).toBe('created');
      expect(result.entity.serviceId).toBe('new-1');
      expect(result.entity.createdAt).toBeTruthy();
      expect(result.entity.updatedAt).toBeTruthy();
      expect(ctx.entities.list().total).toBe(1);
    });

    it('upsert() updates existing entity by serviceId', () => {
      const { ctx } = createMockCtx({
        entities: [makeEntity({ serviceId: 'svc-1', name: 'Old' })],
      });
      ctx.entities.upsert({ serviceId: 'svc-1', name: 'New', type: 'service' });
      expect(ctx.entities.list().total).toBe(1);
      expect(ctx.entities.get('svc-1').entity.name).toBe('New');
    });

    it('delete() removes entity', () => {
      const { ctx } = createMockCtx({
        entities: [makeEntity({ serviceId: 'svc-1' })],
      });
      const result = ctx.entities.delete('svc-1');
      expect(result.status).toBe('deleted');
      expect(ctx.entities.list().total).toBe(0);
    });

    it('delete() throws for missing entity', () => {
      const { ctx } = createMockCtx();
      expect(() => ctx.entities.delete('nonexistent')).toThrow('Entity not found: nonexistent');
    });
  });

  describe('ctx.addon', () => {
    it('returns defaults when no overrides', () => {
      const { ctx } = createMockCtx();
      expect(ctx.addon).toEqual({ id: 'test-addon', version: '0.0.1', tier: 'scripted' });
    });

    it('applies overrides', () => {
      const { ctx } = createMockCtx({ addon: { id: 'my-addon', version: '1.0.0' } });
      expect(ctx.addon.id).toBe('my-addon');
      expect(ctx.addon.version).toBe('1.0.0');
      expect(ctx.addon.tier).toBe('scripted'); // default preserved
    });
  });

  describe('operation capture', () => {
    it('records all entity operations in order', () => {
      const { ctx, entityOps } = createMockCtx({ entities: [makeEntity()] });
      ctx.entities.get('svc-1');
      ctx.entities.list();
      ctx.entities.upsert({ serviceId: 'svc-2', name: 'X', type: 'api' });
      ctx.entities.delete('svc-1');
      expect(entityOps.map(o => o.op)).toEqual(['get', 'list', 'upsert', 'delete']);
    });
  });

  // Phase 5.1: structured logging fields
  describe('structured logging fields', () => {
    it('captures optional fields on log calls', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.info('sync done', { synced: 10, total: 50 });
      expect(logs[0]).toEqual({
        level: 'info',
        message: 'sync done',
        fields: { synced: 10, total: 50 },
      });
    });

    it('works without fields (backward compatible)', () => {
      const { ctx, logs } = createMockCtx();
      ctx.log.info('hello');
      expect(logs[0].level).toBe('info');
      expect(logs[0].message).toBe('hello');
    });

    it('all log levels support fields', () => {
      const { ctx, logs } = createMockCtx();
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
      const original = makeEntity({ serviceId: 'svc-1', createdAt: '2024-01-01T00:00:00Z' });
      const { ctx } = createMockCtx({ entities: [original] });
      ctx.entities.upsert({ serviceId: 'svc-1', name: 'Updated', type: 'service' });
      const { entity } = ctx.entities.get('svc-1');
      expect(entity.createdAt).toBe('2024-01-01T00:00:00Z');
      expect(entity.name).toBe('Updated');
    });
  });

  // Phase 6.2: reset helper
  describe('reset()', () => {
    it('clears logs, httpRequests, and entityOps', () => {
      const mock = createMockCtx({ entities: [makeEntity()] });
      mock.ctx.log.info('test');
      mock.ctx.http.request('GET', '/');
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
      const mock = createMockCtx();
      mock.mockHttpError(() => true, new Error('timeout'));
      expect(() => mock.ctx.http.request('GET', '/')).toThrow('timeout');
    });

    it('only throws when matcher matches', () => {
      const mock = createMockCtx();
      mock.mockHttpError((_m, url) => url === '/fail', new Error('boom'));
      // Non-matching request should work fine
      const resp = mock.ctx.http.request('GET', '/ok');
      expect(resp.status).toBe(200);
      // Matching request should throw
      expect(() => mock.ctx.http.request('GET', '/fail')).toThrow('boom');
    });
  });

  describe('resetAll()', () => {
    it('clears all captured operations', () => {
      const mock = createMockCtx({ entities: [makeEntity()] });
      mock.ctx.log.info('test');
      mock.ctx.http.request('GET', '/');
      mock.ctx.entities.get('svc-1');
      mock.ctx.state.set('k', 'v');

      mock.resetAll();

      expect(mock.logs).toHaveLength(0);
      expect(mock.httpRequests).toHaveLength(0);
      expect(mock.entityOps).toHaveLength(0);
      expect(mock.stateOps).toHaveLength(0);
    });

    it('clears matchers so defaults are returned after resetAll', () => {
      const mock = createMockCtx();
      mock.mockHttpResponse(() => true, { status: 999, body: 'x', headers: {} });

      mock.resetAll();

      const httpResp = mock.ctx.http.request('GET', '/');
      expect(httpResp.status).toBe(200);
    });

    it('clears entity store', () => {
      const mock = createMockCtx({
        entities: [makeEntity({ serviceId: 'svc-1' })],
      });
      mock.resetAll();
      expect(mock.ctx.entities.list().total).toBe(0);
    });

    it('differs from reset() which preserves stores and matchers', () => {
      const mock = createMockCtx({ state: { k: 'v' } });
      mock.mockHttpResponse(() => true, { status: 418, body: 'teapot', headers: {} });

      mock.reset();

      // Stores should still be intact after reset()
      expect(mock.ctx.state.get('k')).toBe('v');
      // Matchers should still be intact after reset()
      const resp = mock.ctx.http.request('GET', '/');
      expect(resp.status).toBe(418);
    });
  });

  describe('defensive guards', () => {
    it('survives config: null without crashing', () => {
      const { ctx } = createMockCtx({ config: null as any });
      expect(ctx.config.get('anything')).toBe('');
    });

    it('survives secrets: null without crashing', () => {
      const { ctx } = createMockCtx({ secrets: null as any });
      expect(ctx.secrets.get('anything')).toBe('');
      expect(ctx.secrets.list()).toEqual([]);
    });
  });

  // The platform has the same list in its own tests (ctx_contract_test.go).
  it('has exactly the features Shoehorn has', () => {
    const { ctx } = createMockCtx();
    expect(Object.keys(ctx).sort()).toEqual(['addon', 'config', 'entities', 'http', 'log', 'secrets', 'state']);
  });
});
