import { describe, expect, it } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import { manifest, manifestFor } from './__fixtures__/manifest.js';

const service = (serviceId: string, name = 'n') => ({ serviceId, name, type: 'service' as const });
// The ids below start with "a:", so the addon is "a".
const manifestA = manifestFor('a');

describe('ctx.entities.upsertMany in the mock', () => {
  it('writes the good entities and lists the bad ones', () => {
    const { ctx, entityOps } = createMockCtx({ manifest: manifestA });
    ctx.entities.upsert(service('a:old'));
    ctx.entities.upsert(service('a:same'));
    const batch = [
      service('a:new'),
      { serviceId: 'a:nameless', type: 'service' } as never,
      service('a:old', 'renamed'),
      { ...service('a:same'), tags: [], description: '' },
      service('a:new'),
      null as never,
    ];
    const result = ctx.entities.upsertMany(batch);
    expect(result).toMatchObject({ created: 1, updated: 1, unchanged: 1 });
    expect(result.failed.map(f => [f.index, f.serviceId])).toEqual([[1, 'a:nameless'], [4, 'a:new'], [5, '']]);
    expect(result.failed[1].error).toContain('same serviceId');
    expect(ctx.entities.get('a:old').entity?.name).toBe('renamed');
    expect(ctx.entities.list().total).toBe(3);
    expect(entityOps.find(op => op.op === 'upsertMany')?.args).toBe(batch);
  });

  it.each([
    ['name', { name: 'x' }], ['tier', { tier: 'high' }], ['lifecycle', { lifecycle: 'production' }],
    ['description', { description: 'x' }], ['owner', { owner: 'x' }], ['tags', { tags: ['x'] }],
    ['links', { links: [{ name: 'x', url: 'https://example.com' }] }],
  ])('counts a changed %s as an update', (_field, change) => {
    const { ctx } = createMockCtx({ manifest: manifestA });
    ctx.entities.upsert(service('a:1'));
    expect(ctx.entities.upsertMany([{ ...service('a:1'), ...change } as never]).updated).toBe(1);
  });

  it('takes 100 and refuses 101', () => {
    const { ctx } = createMockCtx({ manifest: manifestA });
    const batch = Array.from({ length: 101 }, (_, i) => service(`a:${i}`));
    expect(() => ctx.entities.upsertMany(batch)).toThrow('at most 100 entities, and got 101');
    expect(ctx.entities.upsertMany(batch.slice(1)).created).toBe(100);
    expect(ctx.entities.upsertMany([])).toEqual({ created: 0, updated: 0, unchanged: 0, failed: [] });
    expect(() => ctx.entities.upsertMany(undefined as never)).toThrow('takes an array');
  });
});

describe('ctx.state in the mock', () => {
  it('keeps JSON values and starts from the seed', () => {
    const { ctx, stateOps, reset, resetAll } = createMockCtx({ manifest, state: { page: 3 } });
    expect(ctx.state.get<number>('page')).toBe(3);
    expect(ctx.state.get('nothing')).toBeNull();
    const value = { seen: ['a'] };
    ctx.state.set('cursor', value);
    value.seen.push('b');
    expect(ctx.state.get('cursor')).toEqual({ seen: ['a'] });
    ctx.state.delete('page');
    ctx.state.delete('page');
    expect(ctx.state.get('page')).toBeNull();
    expect(stateOps.map(o => o.op)).toEqual(['get', 'get', 'set', 'get', 'delete', 'delete', 'get']);
    reset();
    expect(stateOps).toEqual([]);
    expect(ctx.state.get('cursor')).not.toBeNull();
    resetAll();
    expect(ctx.state.get('cursor')).toBeNull();
  });

  it('refuses what Shoehorn refuses', () => {
    const { ctx } = createMockCtx({ manifest });
    expect(() => ctx.state.set('k', undefined)).toThrow("can't be stored as JSON");
    expect(() => ctx.state.set('', 1)).toThrow('a key is required');
    expect(() => ctx.state.get(5 as never)).toThrow('has to be a string');
    expect(() => ctx.state.set('k'.repeat(129), 1)).toThrow('at most 128 characters');
    expect(() => ctx.state.set('k', 'x'.repeat(65535))).toThrow('65537 bytes');
    ctx.state.set('k', 'x'.repeat(65534));
    for (let i = 1; i < 100; i += 1) ctx.state.set(`k${i}`, i);
    expect(() => ctx.state.set('one-more', 1)).toThrow('one key too many');
    ctx.state.set('k', 1);
  });
});
