import { afterEach, describe, expect, it } from 'vitest';
import type { AddonContext, ReadRequest } from '../backend/types.js';
import { LIMITS } from '../backend/limits.js';
import { createMockCtx } from './mock-ctx.js';

const reads = {
  'open-issues': {
    description: 'Open issues of a project',
    params: { project: { description: 'Project key', required: true }, state: { description: 'One state only' } },
  },
  health: { description: 'Whether the API answers' },
};

function manifestWith(more: Record<string, unknown>, tier = 'scripted'): object {
  return {
    metadata: { slug: 'jira-sync', version: '1.0.0' },
    addon: {
      tier,
      permissions: { shoehorn: ['entities:read', 'entities:write'], network: [{ url: 'https://api.example.com/*', methods: ['GET', 'POST'] }] },
      ...more,
    },
  };
}

const g = globalThis as { ctx?: AddonContext };
afterEach(() => {
  delete g.ctx;
});

const entity = { serviceId: 'jira-sync:1', name: 'One', type: 'service' as const };

describe('mock.ask', () => {
  it('gives handleRead the question, and its answer to whoever asked', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }), state: { issues: [{ key: 'PAY-1', at: null }] } });
    g.ctx = mock.ctx;
    let asked: ReadRequest | undefined;
    const answer = await mock.ask(read => {
      asked = read;
      return { issues: g.ctx!.state.get('issues'), at: new Date(0), left: undefined };
    }, 'open-issues', { project: 'PAY' });
    expect(asked).toEqual({ name: 'open-issues', params: { project: 'PAY' } });
    expect(answer).toEqual({ issues: [{ key: 'PAY-1', at: null }], at: '1970-01-01T00:00:00.000Z' });
  });

  it('answers null for nothing, and waits for a promise', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    expect(await mock.ask(() => undefined, 'health')).toBeNull();
    expect(await mock.ask(async () => Promise.resolve('up'), 'health')).toBe('up');
  });

  it('refuses a question the manifest does not name before the addon runs', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    let ran = 0;
    const handler = (): void => {
      ran += 1;
    };
    await expect(mock.ask(handler, 'closed')).rejects.toMatchObject({ code: 'ADDON_NO_READ' });
    await expect(mock.ask(handler, 'open-issues')).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(mock.ask(handler, 'open-issues', { project: 'PAY', zone: '1', page: '2' })).rejects.toThrow('there is no parameter "page"');
    const name = 'é'.repeat(64); // 64 characters, 128 bytes
    await expect(mock.ask(handler, name)).rejects.toThrow(`no read "${name}". It has`);
    await expect(mock.ask(handler, 'open-issues', { project: 7 } as never)).rejects.toThrow('the parameter "project" has to be text');
    await expect(mock.ask('handleRead' as never, 'health')).rejects.toThrow('needs your handleRead');
    const named = createMockCtx({ manifest: manifestWith({ reads: { health: { description: 'd', params: { constructor: { description: 'd', required: true } } } } }) });
    await expect(named.ask(handler, 'health')).rejects.toThrow('the parameter "constructor" is required');
    expect(ran).toBe(0);
  });

  it('takes a parameter and an answer of exactly the limit, and no more', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    const most = 'x'.repeat(LIMITS.readAnswerBytes - 2); // and its two quotes
    expect(await mock.ask(() => most, 'health')).toBe(most);
    await expect(mock.ask(() => `${most}x`, 'health')).rejects.toMatchObject({ code: 'ADDON_502', reason: 'too_large' });
    const value = 'x'.repeat(LIMITS.readParamBytes);
    expect(await mock.ask(({ params }) => params.project.length, 'open-issues', { project: value })).toBe(LIMITS.readParamBytes);
    await expect(mock.ask(() => 1, 'open-issues', { project: `${value}x` })).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  });

  it('refuses writes only while it answers, also after an answer that threw', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    g.ctx = mock.ctx;
    const write = (): unknown => g.ctx!.entities.upsert(entity);
    await expect(mock.ask(write, 'health')).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    await expect(mock.ask(async () => { await Promise.resolve(); return write(); }, 'health')).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(mock.storedEntities()).toEqual([]);
    write();
    expect(mock.storedEntities()).toHaveLength(1);
  });

  it('keeps refusing writes until the last of two questions is answered', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    g.ctx = mock.ctx;
    let release = (): void => {};
    const slow = mock.ask(() => new Promise(resolve => { release = () => resolve(1); }).then(() => g.ctx!.state.set('k', 1)), 'health');
    await expect(mock.ask(() => g.ctx!.state.set('k', 2), 'health')).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    release();
    await expect(slow).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
  });

  it('refuses a write that handleRead left behind, as Shoehorn does', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    g.ctx = mock.ctx;
    let late: Promise<unknown> = Promise.resolve();
    await mock.ask(() => {
      late = (async () => { for (let i = 0; i < 20; i += 1) await null; g.ctx!.state.set('k', 1); })();
      late.catch(() => {});
      return 1;
    }, 'health');
    await expect(late).rejects.toMatchObject({ code: 'PERMISSION_DENIED' });
    expect(mock.ctx.state.get('k')).toBeNull();
  });

  it('lets a sync write while a question waits for its answer', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    g.ctx = mock.ctx;
    let release = (): void => {};
    const slow = mock.ask(() => new Promise(resolve => { release = () => resolve(1); }), 'health');
    g.ctx.state.set('cursor', 7);
    expect(g.ctx.entities.upsert(entity)).toBeDefined();
    release();
    expect(await slow).toBe(1);
    expect(mock.ctx.state.get('cursor')).toBe(7);
  });

  it('can change the params it got without changing the test\'s', async () => {
    const mock = createMockCtx({ manifest: manifestWith({ reads }) });
    const params = { project: 'PAY' };
    await mock.ask(read => { read.params.project = 'OPS'; }, 'open-issues', params);
    expect(params).toEqual({ project: 'PAY' });
  });
});

describe('addon.reads in the manifest', () => {
  const read = { description: 'd' };
  it.each<[string, unknown, string]>([
    ['a name in capitals', { Open: read }, 'has a read named "Open"'],
    ['a name that ends with a hyphen', { 'open-': read }, 'has a read named "open-"'],
    ['no description', { open: {} }, 'addon.reads.open.description is required'],
    ['an empty description', { open: { description: '' } }, 'addon.reads.open.description is required'],
    ['a parameter with too long a name', { open: { description: 'd', params: { ['p'.repeat(LIMITS.readNameLength + 1)]: read } } }, 'has a parameter named "ppp'],
    ['a long description', { open: { description: 'é'.repeat(LIMITS.readDescriptionLength + 1) } }, 'can be up to 500 characters (got 501)'],
    ['a parameter with a space', { open: { description: 'd', params: { 'a b': read } } }, 'has a parameter named "a b"'],
    ['a parameter without a description', { open: { description: 'd', params: { a: null } } }, 'addon.reads.open.params.a.description is required'],
    ['too many reads', Object.fromEntries(Array.from({ length: LIMITS.reads + 1 }, (_, i) => [`r${i}`, read])), 'up to 20 reads (got 21)'],
    ['too many parameters', { open: { description: 'd', params: Object.fromEntries(Array.from({ length: LIMITS.readParams + 1 }, (_, i) => [`p${i}`, read])) } }, 'up to 10 parameters (got 11)'],
    ['a list', [read], 'addon.reads has to be an object'],
    ['a misspelled field', { open: { description: 'd', param: { a: read } } }, 'addon.reads.open has no field "param". It has: description, params'],
    ['a misspelled field of a parameter', { open: { description: 'd', params: { a: { ...read, requried: true } } } }, 'addon.reads.open.params.a has no field "requried". It has: description, required'],
    ['text for required', { open: { description: 'd', params: { a: { ...read, required: 'true' } } } }, 'addon.reads.open.params.a.required has to be true or false'],
  ])('is refused with %s', (_what, wrong, message) => {
    expect(() => createMockCtx({ manifest: manifestWith({ reads: wrong }) })).toThrow(message);
  });

  it('is taken with as many as there can be', () => {
    const many = (n: number, prefix: string) => Object.fromEntries(Array.from({ length: n }, (_, i) => [prefix + i, read]));
    const full = { ...many(LIMITS.reads, 'r'), r0: { description: 'd', params: many(LIMITS.readParams, 'p') } };
    expect(() => createMockCtx({ manifest: manifestWith({ reads: full }) })).not.toThrow();
  });

  it('is taken with the longest names and descriptions, and refused without code to answer', () => {
    const longest = { ['a'.repeat(LIMITS.readNameLength)]: { description: 'é'.repeat(LIMITS.readDescriptionLength), params: { ['B'.repeat(LIMITS.readNameLength)]: read } } };
    expect(() => createMockCtx({ manifest: manifestWith({ reads: longest }) })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifestWith({ reads: null }) })).not.toThrow();
    expect(() => createMockCtx({ manifest: manifestWith({ reads }, 'declarative') })).toThrow('a declarative addon has none');
  });
});
