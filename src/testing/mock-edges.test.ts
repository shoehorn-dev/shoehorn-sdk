// The mock at the edges of three rules, where a one-character slip leaves every other test green
// (the test-quality review of 0.8.0, QA-11). Shoehorn's side of each is held by its own tests and,
// for the first, by the recorded scenario http/statuses.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIMITS } from '../backend/limits.js';
import { manifest } from './__fixtures__/manifest.js';
import { createMockCtx } from './mock-ctx.js';

afterEach(() => {
  vi.useRealTimers();
});

describe('ctx.http: what counts as a redirect', () => {
  it('returns a 201 that carries a Location, and follows nothing', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse((method, url) => method === 'POST' && url === 'https://api.example.com/items', {
      status: 201,
      headers: { Location: '/items/7' },
      body: { id: 7 },
    });

    const answer = mock.ctx.http.request('POST', 'https://api.example.com/items', { body: '{}' });

    expect(answer.status).toBe(201);
    expect(answer.headers.location).toBe('/items/7');
    expect(mock.httpRequests.map(request => request.url)).toEqual(['https://api.example.com/items']);
  });

  it('returns a 302 that names no Location, and follows nothing', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 302, headers: {}, body: 'moved, without saying where' });

    const answer = mock.ctx.http.request('GET', 'https://api.example.com/moved-nowhere');

    expect(answer.status).toBe(302);
    expect(answer.body).toBe('moved, without saying where');
    expect(mock.httpRequests).toHaveLength(1);
  });

  it('follows a 302 that names one', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse((_, url) => url.endsWith('/moved'), { status: 302, headers: { Location: 'https://api.example.com/items' }, body: '' });
    mock.mockHttpResponse((_, url) => url.endsWith('/items'), { status: 200, headers: {}, body: { items: [] } });

    const answer = mock.ctx.http.request('GET', 'https://api.example.com/moved');

    expect(answer.status).toBe(200);
    expect(mock.httpRequests.map(request => request.url)).toEqual(['https://api.example.com/moved', 'https://api.example.com/items']);
  });
});

describe('ctx.http: the size of a request body', () => {
  it('sends a body of exactly the limit', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 200, headers: {}, body: {} });

    const answer = mock.ctx.http.request('POST', 'https://api.example.com/items', { body: 'x'.repeat(LIMITS.httpRequestBytes) });

    expect(answer.status).toBe(200);
    expect(mock.httpRequests).toHaveLength(1);
  });

  it('refuses one byte more, and sends nothing', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 200, headers: {}, body: {} });

    expect(() => mock.ctx.http.request('POST', 'https://api.example.com/items', { body: 'x'.repeat(LIMITS.httpRequestBytes + 1) })).toThrow(
      `request body size ${LIMITS.httpRequestBytes + 1} exceeds maximum ${LIMITS.httpRequestBytes} bytes`,
    );
    expect(mock.httpRequests).toHaveLength(0);
  });

  it('counts bytes, not characters', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse(() => true, { status: 200, headers: {}, body: {} });
    // Two bytes each in UTF-8: half the limit in characters is the limit in bytes.
    const half = LIMITS.httpRequestBytes / 2;

    expect(mock.ctx.http.request('POST', 'https://api.example.com/items', { body: 'é'.repeat(half) }).status).toBe(200);
    expect(() => mock.ctx.http.request('POST', 'https://api.example.com/items', { body: 'é'.repeat(half) + 'x' })).toThrow('exceeds maximum');
  });
});

describe('ctx.entities.upsert: when an entity was last changed', () => {
  const entity = { serviceId: 'test-addon:edge-1', name: 'First name', type: 'service' } as const;

  it('moves updatedAt when a field changed, and leaves createdAt', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
    const { ctx } = createMockCtx({ manifest });
    const created = ctx.entities.upsert(entity);

    vi.setSystemTime(new Date('2026-12-27T11:30:00Z'));
    const changed = ctx.entities.upsert({ ...entity, name: 'Second name' });

    expect(created.entity).toMatchObject({ createdAt: '2026-12-27T10:00:00.000Z', updatedAt: '2026-12-27T10:00:00.000Z' });
    expect(changed.status).toBe('updated');
    expect(changed.entity).toMatchObject({ createdAt: '2026-12-27T10:00:00.000Z', updatedAt: '2026-12-27T11:30:00.000Z' });
    expect(ctx.entities.get(entity.serviceId)?.entity).toMatchObject({ name: 'Second name', updatedAt: '2026-12-27T11:30:00.000Z' });
  });

  it('leaves updatedAt alone when nothing changed', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-27T10:00:00Z'));
    const { ctx } = createMockCtx({ manifest });
    ctx.entities.upsert(entity);

    vi.setSystemTime(new Date('2026-12-27T11:30:00Z'));
    const again = ctx.entities.upsert(entity);

    expect(again.status).toBe('unchanged');
    expect(again.entity.updatedAt).toBe('2026-12-27T10:00:00.000Z');
  });
});
