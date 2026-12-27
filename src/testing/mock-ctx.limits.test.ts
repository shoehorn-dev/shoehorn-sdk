// Two places where the mock let a test pass that Shoehorn would fail, or the other way round
// (the correctness review of 0.8.0, CR-4 and CR-9). The conformance suite holds the mock to
// Shoehorn's answers for both (http/large-answer, log/unwritable). These tests cover what the
// suite can't see: what the mock captures, and a body registered as an object.

import { describe, it, expect } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import { manifest } from './__fixtures__/manifest.js';
import { ErrorCode, isAddonError } from '../backend/errors.js';
import { LIMITS } from '../backend/limits.js';

const API = 'https://api.example.com';

function thrownBy(fn: () => unknown): unknown {
  try {
    fn();
  } catch (e) {
    return e;
  }
  return undefined;
}

describe('an answer over LIMITS.httpResponseBytes', () => {
  it('throws RESPONSE_TOO_LARGE with the size, as Shoehorn does for a body with a known length', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse((_, url) => url.endsWith('/big'), { status: 200, body: 'x'.repeat(LIMITS.httpResponseBytes + 1), headers: {} });

    const e = thrownBy(() => mock.ctx.http.request('GET', `${API}/big`));

    // Its own code, not UPSTREAM: the same request fails the same way every time, and code that
    // pages can ask for less.
    expect(isAddonError(e) && e.code).toBe(ErrorCode.RESPONSE_TOO_LARGE);
    expect((e as Error).message).toBe(`response body size ${LIMITS.httpResponseBytes + 1} exceeds maximum ${LIMITS.httpResponseBytes} bytes`);
    expect(mock.httpRequests, 'the request went out before the answer was too large').toHaveLength(1);
  });

  it('hands over an answer of exactly the limit', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse((_, url) => url.endsWith('/fits'), { status: 200, body: 'x'.repeat(LIMITS.httpResponseBytes), headers: {} });

    expect((mock.ctx.http.request<string>('GET', `${API}/fits`).body).length).toBe(LIMITS.httpResponseBytes);
  });

  it('counts bytes, not characters', () => {
    const mock = createMockCtx({ manifest });
    // Two bytes a character: half the limit in characters is the limit in bytes, and one more is over.
    const half = LIMITS.httpResponseBytes / 2;
    mock.mockHttpResponse((_, url) => url.endsWith('/fits'), { status: 200, body: 'ä'.repeat(half), headers: {} });
    mock.mockHttpResponse((_, url) => url.endsWith('/big'), { status: 200, body: 'ä'.repeat(half + 1), headers: {} });

    expect(mock.ctx.http.request<string>('GET', `${API}/fits`).body).toHaveLength(half);
    expect(thrownBy(() => mock.ctx.http.request('GET', `${API}/big`))).toMatchObject({ code: ErrorCode.RESPONSE_TOO_LARGE });
  });

  it('measures a body registered as an object by the JSON a server would send', () => {
    const mock = createMockCtx({ manifest });
    const issues = Array.from({ length: 100 }, (_, i) => ({ key: `PROJ-${i}`, description: 'x'.repeat(11_000) }));
    mock.mockHttpResponse((_, url) => url.endsWith('/issues'), { status: 200, body: { issues }, headers: {} });
    mock.mockHttpResponse((_, url) => url.endsWith('/half'), { status: 200, body: { issues: issues.slice(0, 50) }, headers: {} });

    expect(thrownBy(() => mock.ctx.http.request('GET', `${API}/issues`))).toMatchObject({ code: ErrorCode.RESPONSE_TOO_LARGE });
    expect(mock.ctx.http.request<{ issues: unknown[] }>('GET', `${API}/half`).body.issues).toHaveLength(50);
  });

  it('applies to the answer a redirect leads to', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpResponse((_, url) => url.endsWith('/moved'), { status: 302, body: '', headers: { Location: `${API}/big` } });
    mock.mockHttpResponse((_, url) => url.endsWith('/big'), { status: 200, body: 'x'.repeat(LIMITS.httpResponseBytes + 1), headers: {} });

    expect(thrownBy(() => mock.ctx.http.request('GET', `${API}/moved`))).toMatchObject({ code: ErrorCode.RESPONSE_TOO_LARGE });
  });

  it('keeps UPSTREAM for a request that failed on the way', () => {
    const mock = createMockCtx({ manifest });
    mock.mockHttpFailure((_, url) => url.endsWith('/down'), 'timeout');

    expect(thrownBy(() => mock.ctx.http.request('GET', `${API}/down`))).toMatchObject({ code: ErrorCode.UPSTREAM });
  });
});

describe('logging never throws', () => {
  it('keeps the line and leaves out fields that JSON cannot hold', () => {
    const { ctx, logs } = createMockCtx({ manifest });
    const loop: Record<string, unknown> = {};
    loop.self = loop;

    ctx.log.error('a cycle', loop);
    ctx.log.warn('a bigint', { n: 10n });
    ctx.log.info('a function', (() => undefined) as never);
    ctx.log.debug('toJSON gives nothing', { toJSON: () => undefined });

    // The line says its fields were left out, as the addon's log in Shoehorn does.
    expect(logs).toEqual([
      { level: 'error', message: 'a cycle', fieldsLeftOut: true },
      { level: 'warn', message: 'a bigint', fieldsLeftOut: true },
      { level: 'info', message: 'a function', fieldsLeftOut: true },
      { level: 'debug', message: 'toJSON gives nothing', fieldsLeftOut: true },
    ]);
  });

  it('still captures the fields Shoehorn would write', () => {
    const { ctx, logs } = createMockCtx({ manifest });

    ctx.log.info('synced', { items: 3 });

    expect(logs).toEqual([{ level: 'info', message: 'synced', fields: { items: 3 } }]);
  });

  it('replaces a message that cannot be shown as text, and keeps its fields', () => {
    const { ctx, logs } = createMockCtx({ manifest });

    ctx.log.info(Object.create(null) as never, { kept: true });
    ctx.log.info({ toString: () => { throw new Error('no'); } } as never);

    expect(logs).toEqual([
      { level: 'info', message: "[a message that can't be shown as text]", fields: { kept: true } },
      { level: 'info', message: "[a message that can't be shown as text]" },
    ]);
  });
});
