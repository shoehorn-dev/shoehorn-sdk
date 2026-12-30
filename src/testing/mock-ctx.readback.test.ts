import { describe, expect, it } from 'vitest';
import type { HttpResponse } from '../backend/index.js';
import { createMockCtx } from './index.js';

const manifest = {
  metadata: { slug: 'crawler' },
  addon: { permissions: { network: [{ url: 'https://api.example.com/*' }], shoehorn: ['entities:write'] } },
};

describe('storedEntities', () => {
  it('shows what the addon wrote, without a read scope', () => {
    const { ctx, storedEntities, reset, resetAll } = createMockCtx({ manifest });
    ctx.entities.upsert({ serviceId: 'crawler:b', name: 'B', type: 'service' });
    ctx.entities.upsert({ serviceId: 'crawler:a', name: 'A', type: 'service' });

    expect(() => ctx.entities.get('crawler:a')).toThrow(/entities:read/);
    expect(storedEntities().map(e => e.serviceId)).toEqual(['crawler:a', 'crawler:b']);

    ctx.entities.delete('crawler:a');
    reset();
    expect(storedEntities().map(e => e.name)).toEqual(['B']);
    resetAll();
    expect(storedEntities()).toEqual([]);
  });

  it('gives copies', () => {
    const { ctx, storedEntities } = createMockCtx({ manifest });
    ctx.entities.upsert({ serviceId: 'crawler:a', name: 'A', type: 'service' });
    storedEntities()[0]!.name = 'changed';
    expect(storedEntities()[0]!.name).toBe('A');
  });
});

describe('mockHttpResponse with a function', () => {
  it('answers from the request, once per request', () => {
    const { ctx, mockHttpResponse } = createMockCtx({ manifest });
    let calls = 0;
    mockHttpResponse(() => true, request => {
      calls += 1;
      request.headers['x-changed'] = 'yes';
      return { status: 200, body: { page: new URL(request.url).searchParams.get('page'), method: request.method }, headers: {} };
    });
    const page = (n: number): unknown => ctx.http.request('GET', `https://api.example.com/items?page=${n}`).body;

    expect([page(1), page(2)]).toEqual([{ page: '1', method: 'GET' }, { page: '2', method: 'GET' }]);
    expect(calls).toBe(2);
  });

  it('follows a redirect the function answers with', () => {
    const { ctx, mockHttpResponse, httpRequests } = createMockCtx({ manifest });
    mockHttpResponse(() => true, (request): HttpResponse => request.url.endsWith('/old')
      ? { status: 302, body: '', headers: { Location: 'https://api.example.com/new' } }
      : { status: 200, body: 'moved', headers: {} });

    expect(ctx.http.request('GET', 'https://api.example.com/old').body).toBe('moved');
    expect(httpRequests.map(r => r.url)).toEqual(['https://api.example.com/old', 'https://api.example.com/new']);
    expect(httpRequests[0]!.sent.headers['x-changed']).toBeUndefined();
  });
});
