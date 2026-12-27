import { describe, it, expect } from 'vitest';
import { createMockCtx } from './index.js';
import { manifest, ok } from './__fixtures__/manifest.js';

// The same calls and answers as internal/addons/http_options_test.go in the platform.

const U = 'https://api.example.com/x';
const bad = (value: unknown): never => value as never;

describe('ctx.http.request options', () => {
  it.each<[string, unknown[], string]>([
    ['object body', ['POST', U, { body: { a: 1 } }], 'options.body has to be a string, got object. Use JSON.stringify() to send JSON'],
    ['number body', ['POST', U, { body: 5 }], 'options.body has to be a string, got number'],
    ['function body', ['POST', U, { body: () => 1 }], 'options.body has to be a string, got function'],
    ['binary body', ['POST', U, { body: new Uint8Array([1]) }], 'options.body has to be a string, got Uint8Array'],
    ['null header', ['GET', U, { headers: { 'X-A': null } }], 'header X-A has to be a string, number or boolean, got null'],
    ['array header', ['GET', U, { headers: { 'X-A': ['1'] } }], 'header X-A has to be a string, number or boolean, got array'],
    ['NaN header', ['GET', U, { headers: { 'X-A': NaN } }], 'header X-A has to be a string, number or boolean, got NaN'],
    ['headers as an array', ['GET', U, { headers: [['X-A', '1']] }], 'options.headers has to be a plain object, got array'],
    ['headers as a Map', ['GET', U, { headers: new Map([['X-A', '1']]) }], 'options.headers has to be a plain object, got Map'],
    ['text timeout', ['GET', U, { timeout: '10' }], 'options.timeout has to be a number of seconds, got string'],
    ['text options', ['GET', U, 'body'], 'options has to be a plain object, got string'],
    ['no url', ['GET', undefined], 'url has to be a string, got undefined'],
    ['no method', [undefined, U], 'method has to be a string, got undefined'],
    ['NUL in the url', ['GET', `${U}\u0000tail`], "url can't hold U+0000"],
    ['header name', ['GET', U, { headers: { 'X A': '1' } }], '"X A" isn\'t a valid header name'],
    ['header value', ['GET', U, { headers: { 'X-A': 's3cret\n' } }], "the value of header X-A holds a character HTTP doesn't allow"],
    ['forbidden header', ['GET', U, { headers: { Host: 'x' } }], 'header "Host" is forbidden in addon HTTP requests'],
  ])('%s throws, and nothing is sent', (_name, args, message) => {
    const { ctx, httpRequests } = createMockCtx({ manifest });
    const call = () => ctx.http.request(...(args as [string, string]));
    expect(call).toThrow(message);
    expect(call).not.toThrow('s3cret');
    expect(httpRequests).toEqual([]);
  });

  it.each<[string, unknown]>([
    ['nothing', undefined], ['null', null], ['no prototype', Object.create(null)],
    ['unset fields', { body: null, headers: null, timeout: undefined }],
    ['unset header', { headers: { 'X-A': undefined } }],
    ['numbers, booleans and accents', { headers: { 'X-A': 1.5, 'X-B': true, 'X-C': 'é' } }],
    ['any timeout number', { timeout: NaN }], ['a fraction', { timeout: 0.5 }],
    ['another case', { Body: 'x', HEADERS: { 'X-A': '1' } }],
  ])('%s is fine', (_name, options) => {
    const { ctx, httpRequests, logs, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse(() => true, ok);
    ctx.http.request('POST', U, bad(options));
    expect(httpRequests).toHaveLength(1);
    expect(logs).toEqual([]);
  });

  it('an unknown name is sent anyway, with one warning in the log', () => {
    const { ctx, httpRequests, logs, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse(() => true, ok);
    ctx.http.request('POST', U, bad({ data: 'x', body: 'ok' }));
    ctx.http.request('POST', U, bad({ data: 'x' }));
    expect(httpRequests).toHaveLength(2);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ level: 'warn', message: expect.stringContaining('"data"') });
  });
});
