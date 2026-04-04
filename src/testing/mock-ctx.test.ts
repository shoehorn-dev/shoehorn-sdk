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

  describe('ctx.cache', () => {
    it('get() returns null for missing key', () => {
      const { ctx } = createMockCtx();
      expect(ctx.cache!.get('missing')).toBeNull();
    });

    it('set() stores a value and get() retrieves it', () => {
      const { ctx } = createMockCtx();
      ctx.cache!.set('key1', { data: 42 });
      expect(ctx.cache!.get('key1')).toEqual({ data: 42 });
    });

    it('delete() removes a cached value', () => {
      const { ctx } = createMockCtx();
      ctx.cache!.set('key1', 'value');
      ctx.cache!.delete('key1');
      expect(ctx.cache!.get('key1')).toBeNull();
    });

    it('has() returns true for existing key and false for missing', () => {
      const { ctx } = createMockCtx();
      ctx.cache!.set('exists', 1);
      expect(ctx.cache!.has('exists')).toBe(true);
      expect(ctx.cache!.has('nope')).toBe(false);
    });

    it('seeds cache from options.cache', () => {
      const { ctx } = createMockCtx({ cache: { pre: 'seeded' } });
      expect(ctx.cache!.get('pre')).toBe('seeded');
    });

    it('captures cacheOps in order', () => {
      const { ctx, cacheOps } = createMockCtx();
      ctx.cache!.set('a', 1);
      ctx.cache!.get('a');
      ctx.cache!.has('a');
      ctx.cache!.delete('a');
      expect(cacheOps.map(o => o.op)).toEqual(['set', 'get', 'has', 'delete']);
    });

    it('records key and value on set ops', () => {
      const { ctx, cacheOps } = createMockCtx();
      ctx.cache!.set('k', 'v');
      expect(cacheOps[0]).toEqual({ op: 'set', key: 'k', value: 'v' });
    });

    it('records TTL when provided to set()', () => {
      const { ctx, cacheOps } = createMockCtx();
      ctx.cache!.set('k', 'v', 300);
      expect(cacheOps[0]).toEqual({ op: 'set', key: 'k', value: 'v', ttl: 300 });
    });

    it('does not include ttl when not provided', () => {
      const { ctx, cacheOps } = createMockCtx();
      ctx.cache!.set('k', 'v');
      expect(cacheOps[0].ttl).toBeUndefined();
    });
  });

  describe('ctx.events', () => {
    it('publish() captures topic and payload', () => {
      const { ctx, eventOps } = createMockCtx();
      ctx.events!.publish('user.created', { userId: '1' });
      expect(eventOps).toHaveLength(1);
      expect(eventOps[0]).toEqual({
        op: 'publish',
        topic: 'user.created',
        payload: { userId: '1' },
      });
    });

    it('publish() captures optional key', () => {
      const { ctx, eventOps } = createMockCtx();
      ctx.events!.publish('order.placed', { orderId: '99' }, 'partition-key');
      expect(eventOps[0]).toEqual({
        op: 'publish',
        topic: 'order.placed',
        payload: { orderId: '99' },
        key: 'partition-key',
      });
    });

    it('publish() without key does not include key field', () => {
      const { ctx, eventOps } = createMockCtx();
      ctx.events!.publish('topic', 'data');
      expect(eventOps[0].key).toBeUndefined();
    });

    it('subscribe() captures topic', () => {
      const { ctx, eventOps } = createMockCtx();
      ctx.events!.subscribe('topic.x', () => {});
      expect(eventOps).toHaveLength(1);
      expect(eventOps[0]).toEqual({ op: 'subscribe', topic: 'topic.x' });
    });

    it('captures publish and subscribe in order', () => {
      const { ctx, eventOps } = createMockCtx();
      ctx.events!.subscribe('t1', () => {});
      ctx.events!.publish('t2', {});
      ctx.events!.publish('t3', {});
      expect(eventOps.map(o => o.op)).toEqual(['subscribe', 'publish', 'publish']);
      expect(eventOps.map(o => o.topic)).toEqual(['t1', 't2', 't3']);
    });
  });

  describe('ctx.db', () => {
    it('query() returns empty result by default', () => {
      const { ctx } = createMockCtx();
      const result = ctx.db!.query('SELECT * FROM users');
      expect(result).toEqual({ rows: [], rowCount: 0 });
    });

    it('query() returns matched result from mockDbResult', () => {
      const mock = createMockCtx();
      mock.mockDbResult(
        sql => sql.includes('users'),
        { rows: [{ id: 1, name: 'Alice' }], rowCount: 1 },
      );
      const result = mock.ctx.db!.query('SELECT * FROM users WHERE id = 1');
      expect(result.rows).toEqual([{ id: 1, name: 'Alice' }]);
      expect(result.rowCount).toBe(1);
    });

    it('first matching db result wins', () => {
      const mock = createMockCtx();
      mock.mockDbResult(() => true, { rows: [{ first: true }], rowCount: 1 });
      mock.mockDbResult(() => true, { rows: [{ second: true }], rowCount: 1 });
      const result = mock.ctx.db!.query('anything');
      expect(result.rows).toEqual([{ first: true }]);
    });

    it('captures dbOps with sql and params', () => {
      const { ctx, dbOps } = createMockCtx();
      ctx.db!.query('SELECT * FROM t WHERE id = $1', [42]);
      expect(dbOps).toHaveLength(1);
      expect(dbOps[0]).toEqual({ sql: 'SELECT * FROM t WHERE id = $1', params: [42] });
    });

    it('captures dbOps without params when not provided', () => {
      const { ctx, dbOps } = createMockCtx();
      ctx.db!.query('SELECT 1');
      expect(dbOps[0]).toEqual({ sql: 'SELECT 1' });
      expect(dbOps[0].params).toBeUndefined();
    });
  });

  describe('ctx.search', () => {
    it('search() returns empty result by default', () => {
      const { ctx } = createMockCtx();
      const result = ctx.search!.search('my-index', 'hello');
      expect(result).toEqual({ hits: [], totalHits: 0, query: 'hello' });
    });

    it('search() returns matched result from mockSearchResult', () => {
      const mock = createMockCtx();
      mock.mockSearchResult(
        (index, query) => index === 'docs' && query === 'test',
        { hits: [{ id: 'd1', score: 0.9 }], totalHits: 1, query: 'test' },
      );
      const result = mock.ctx.search!.search('docs', 'test');
      expect(result.hits).toEqual([{ id: 'd1', score: 0.9 }]);
      expect(result.totalHits).toBe(1);
    });

    it('first matching search result wins', () => {
      const mock = createMockCtx();
      mock.mockSearchResult(() => true, { hits: [{ first: true }], totalHits: 1, query: 'q' });
      mock.mockSearchResult(() => true, { hits: [{ second: true }], totalHits: 1, query: 'q' });
      const result = mock.ctx.search!.search('idx', 'q');
      expect(result.hits).toEqual([{ first: true }]);
    });

    it('captures searchOps with index, query, and options', () => {
      const { ctx, searchOps } = createMockCtx();
      ctx.search!.search('products', 'laptop', { limit: 10 });
      expect(searchOps).toHaveLength(1);
      expect(searchOps[0]).toEqual({
        index: 'products',
        query: 'laptop',
        options: { limit: 10 },
      });
    });

    it('captures searchOps without options when not provided', () => {
      const { ctx, searchOps } = createMockCtx();
      ctx.search!.search('idx', 'q');
      expect(searchOps[0]).toEqual({ index: 'idx', query: 'q' });
      expect(searchOps[0].options).toBeUndefined();
    });
  });

  describe('ctx.kv', () => {
    it('get() returns null for missing key', () => {
      const { ctx } = createMockCtx();
      expect(ctx.kv!.get('missing')).toBeNull();
    });

    it('set() stores a value and get() retrieves it', () => {
      const { ctx } = createMockCtx();
      ctx.kv!.set('key1', { nested: true });
      expect(ctx.kv!.get('key1')).toEqual({ nested: true });
    });

    it('delete() removes a value', () => {
      const { ctx } = createMockCtx();
      ctx.kv!.set('key1', 'val');
      ctx.kv!.delete('key1');
      expect(ctx.kv!.get('key1')).toBeNull();
    });

    it('has() returns true for existing key and false for missing', () => {
      const { ctx } = createMockCtx();
      ctx.kv!.set('exists', 1);
      expect(ctx.kv!.has('exists')).toBe(true);
      expect(ctx.kv!.has('nope')).toBe(false);
    });

    it('seeds kv store from options.kv', () => {
      const { ctx } = createMockCtx({ kv: { myKey: 'myVal' } });
      expect(ctx.kv!.get('myKey')).toBe('myVal');
    });

    it('list() returns all keys when no prefix', () => {
      const { ctx } = createMockCtx({ kv: { a: 1, b: 2, c: 3 } });
      const keys = ctx.kv!.list();
      expect(keys).toEqual(['a', 'b', 'c']);
    });

    it('list() filters by prefix', () => {
      const { ctx } = createMockCtx({ kv: { 'user:1': 'a', 'user:2': 'b', 'order:1': 'c' } });
      const keys = ctx.kv!.list('user:');
      expect(keys).toEqual(['user:1', 'user:2']);
    });

    it('list() returns empty array when no keys match prefix', () => {
      const { ctx } = createMockCtx({ kv: { a: 1 } });
      expect(ctx.kv!.list('z:')).toEqual([]);
    });

    it('captures kvOps in order', () => {
      const { ctx, kvOps } = createMockCtx();
      ctx.kv!.set('k', 'v');
      ctx.kv!.get('k');
      ctx.kv!.has('k');
      ctx.kv!.list();
      ctx.kv!.delete('k');
      expect(kvOps.map(o => o.op)).toEqual(['set', 'get', 'has', 'list', 'delete']);
    });

    it('captures key and value on set ops', () => {
      const { ctx, kvOps } = createMockCtx();
      ctx.kv!.set('myKey', 42);
      expect(kvOps[0]).toEqual({ op: 'set', key: 'myKey', value: 42 });
    });

    it('captures prefix on list ops', () => {
      const { ctx, kvOps } = createMockCtx();
      ctx.kv!.list('pfx:');
      expect(kvOps[0]).toEqual({ op: 'list', prefix: 'pfx:' });
    });

    it('list op does not include prefix when not provided', () => {
      const { ctx, kvOps } = createMockCtx();
      ctx.kv!.list();
      expect(kvOps[0]).toEqual({ op: 'list' });
      expect(kvOps[0].prefix).toBeUndefined();
    });
  });

  describe('ctx.notifications', () => {
    it('send() captures userId, title, body', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.send('user-1', 'Hello', 'World');
      expect(notificationOps).toHaveLength(1);
      expect(notificationOps[0]).toEqual({
        op: 'send',
        userId: 'user-1',
        title: 'Hello',
        body: 'World',
      });
    });

    it('send() captures options when provided', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.send('user-1', 'Alert', 'Disk full', { severity: 'critical' } as any);
      expect(notificationOps[0].options).toEqual({ severity: 'critical' });
    });

    it('send() does not include options when not provided', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.send('user-1', 'Hi', 'There');
      expect(notificationOps[0].options).toBeUndefined();
    });

    it('broadcast() captures title and body', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.broadcast('Maintenance', 'Downtime at 3am');
      expect(notificationOps).toHaveLength(1);
      expect(notificationOps[0]).toEqual({
        op: 'broadcast',
        title: 'Maintenance',
        body: 'Downtime at 3am',
      });
    });

    it('broadcast() captures options when provided', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.broadcast('Update', 'New version', { channel: 'slack' } as any);
      expect(notificationOps[0].options).toEqual({ channel: 'slack' });
    });

    it('broadcast() does not include userId', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.broadcast('T', 'B');
      expect(notificationOps[0].userId).toBeUndefined();
    });

    it('captures send and broadcast in order', () => {
      const { ctx, notificationOps } = createMockCtx();
      ctx.notifications!.send('u1', 'A', 'B');
      ctx.notifications!.broadcast('C', 'D');
      ctx.notifications!.send('u2', 'E', 'F');
      expect(notificationOps.map(o => o.op)).toEqual(['send', 'broadcast', 'send']);
    });
  });

  describe('resetAll()', () => {
    it('clears all captured operations', () => {
      const mock = createMockCtx({ entities: [makeEntity()] });
      mock.ctx.log.info('test');
      mock.ctx.http.request('GET', '/');
      mock.ctx.entities.get('svc-1');
      mock.ctx.cache!.set('a', 1);
      mock.ctx.events!.publish('t', {});
      mock.ctx.db!.query('SELECT 1');
      mock.ctx.search!.search('idx', 'q');
      mock.ctx.kv!.set('k', 'v');
      mock.ctx.notifications!.send('u', 'T', 'B');

      mock.resetAll();

      expect(mock.logs).toHaveLength(0);
      expect(mock.httpRequests).toHaveLength(0);
      expect(mock.entityOps).toHaveLength(0);
      expect(mock.cacheOps).toHaveLength(0);
      expect(mock.eventOps).toHaveLength(0);
      expect(mock.dbOps).toHaveLength(0);
      expect(mock.searchOps).toHaveLength(0);
      expect(mock.kvOps).toHaveLength(0);
      expect(mock.notificationOps).toHaveLength(0);
    });

    it('clears matchers so defaults are returned after resetAll', () => {
      const mock = createMockCtx();
      mock.mockHttpResponse(() => true, { status: 999, body: 'x', headers: {} });
      mock.mockDbResult(() => true, { rows: [{ x: 1 }], rowCount: 1 });
      mock.mockSearchResult(() => true, { hits: [{ x: 1 }], totalHits: 1, query: 'q' });

      mock.resetAll();

      const httpResp = mock.ctx.http.request('GET', '/');
      expect(httpResp.status).toBe(200);
      const dbResp = mock.ctx.db!.query('SELECT 1');
      expect(dbResp).toEqual({ rows: [], rowCount: 0 });
      const searchResp = mock.ctx.search!.search('idx', 'q');
      expect(searchResp).toEqual({ hits: [], totalHits: 0, query: 'q' });
    });

    it('clears entity store', () => {
      const mock = createMockCtx({
        entities: [makeEntity({ serviceId: 'svc-1' })],
      });
      mock.resetAll();
      expect(mock.ctx.entities.list().total).toBe(0);
    });

    it('clears cache store', () => {
      const mock = createMockCtx({ cache: { myKey: 'val' } });
      mock.resetAll();
      expect(mock.ctx.cache!.get('myKey')).toBeNull();
    });

    it('clears kv store', () => {
      const mock = createMockCtx({ kv: { myKey: 'val' } });
      mock.resetAll();
      expect(mock.ctx.kv!.get('myKey')).toBeNull();
      expect(mock.ctx.kv!.list()).toEqual([]);
    });

    it('differs from reset() which preserves stores and matchers', () => {
      const mock = createMockCtx({ cache: { k: 'v' }, kv: { j: 'w' } });
      mock.mockHttpResponse(() => true, { status: 418, body: 'teapot', headers: {} });

      mock.reset();

      // Stores should still be intact after reset()
      expect(mock.ctx.cache!.get('k')).toBe('v');
      expect(mock.ctx.kv!.get('j')).toBe('w');
      // Matchers should still be intact after reset()
      const resp = mock.ctx.http.request('GET', '/');
      expect(resp.status).toBe(418);
    });
  });

  describe('adapters option', () => {
    it('includes all adapters by default', () => {
      const { ctx } = createMockCtx();
      expect(ctx.cache).toBeDefined();
      expect(ctx.events).toBeDefined();
      expect(ctx.db).toBeDefined();
      expect(ctx.search).toBeDefined();
      expect(ctx.kv).toBeDefined();
      expect(ctx.notifications).toBeDefined();
    });

    it('only includes specified adapters', () => {
      const { ctx } = createMockCtx({ adapters: ['cache', 'kv'] });
      expect(ctx.cache).toBeDefined();
      expect(ctx.kv).toBeDefined();
      expect(ctx.events).toBeUndefined();
      expect(ctx.db).toBeUndefined();
      expect(ctx.search).toBeUndefined();
      expect(ctx.notifications).toBeUndefined();
    });

    it('empty adapters array makes all optional adapters undefined', () => {
      const { ctx } = createMockCtx({ adapters: [] });
      expect(ctx.cache).toBeUndefined();
      expect(ctx.events).toBeUndefined();
      expect(ctx.db).toBeUndefined();
      expect(ctx.search).toBeUndefined();
      expect(ctx.kv).toBeUndefined();
      expect(ctx.notifications).toBeUndefined();
    });

    it('core adapters are always present regardless of adapters option', () => {
      const { ctx } = createMockCtx({ adapters: [] });
      // log, config, http, entities, secrets, addon are always available
      expect(ctx.log).toBeDefined();
      expect(ctx.config).toBeDefined();
      expect(ctx.http).toBeDefined();
      expect(ctx.entities).toBeDefined();
      expect(ctx.secrets).toBeDefined();
      expect(ctx.addon).toBeDefined();
    });

    it('single adapter can be included', () => {
      const { ctx } = createMockCtx({ adapters: ['notifications'] });
      expect(ctx.notifications).toBeDefined();
      expect(ctx.cache).toBeUndefined();
      expect(ctx.events).toBeUndefined();
      expect(ctx.db).toBeUndefined();
      expect(ctx.search).toBeUndefined();
      expect(ctx.kv).toBeUndefined();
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

    it('set undefined is retrieved as undefined (has returns true)', () => {
      const { ctx } = createMockCtx();
      ctx.cache!.set('k', undefined);
      expect(ctx.cache!.get('k')).toBeUndefined();
      expect(ctx.cache!.has('k')).toBe(true);
    });

    it('set null is retrieved as null (has returns true)', () => {
      const { ctx } = createMockCtx();
      ctx.cache!.set('k', null);
      expect(ctx.cache!.get('k')).toBeNull();
      expect(ctx.cache!.has('k')).toBe(true);
    });

    it('calling method on disabled adapter throws TypeError', () => {
      const { ctx } = createMockCtx({ adapters: [] });
      expect(() => ctx.cache!.get('k')).toThrow(TypeError);
      expect(() => ctx.events!.publish('t', {})).toThrow(TypeError);
      expect(() => ctx.db!.query('SELECT 1')).toThrow(TypeError);
      expect(() => ctx.search!.search('idx', 'q')).toThrow(TypeError);
      expect(() => ctx.kv!.get('k')).toThrow(TypeError);
      expect(() => ctx.notifications!.send('u', 't', 'b')).toThrow(TypeError);
    });

    it('optional chaining on disabled adapter is a safe no-op', () => {
      const { ctx } = createMockCtx({ adapters: [] });
      expect(ctx.cache?.get('k')).toBeUndefined();
      expect(ctx.events?.publish('t', {})).toBeUndefined();
      expect(ctx.kv?.has('k')).toBeUndefined();
    });
  });
});
