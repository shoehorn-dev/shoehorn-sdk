import { describe, expect, it } from 'vitest';
import { ErrorCode, isAddonError, type AddonContext } from '../backend/index.js';
import { createMockCtx } from './index.js';

// What the mock takes from a manifest. The conformance suite holds the answers to Shoehorn's; these
// tests cover the manifest shapes it reads, and a test without one.

const manifest = {
  schemaVersion: 1,
  kind: 'addon',
  metadata: { slug: 'jira-sync', name: 'Jira Sync', version: '2.1.0' },
  addon: {
    tier: 'scripted',
    permissions: {
      network: [
        { url: 'https://acme.atlassian.net/rest/*', methods: ['GET'] },
        { url: 'https://acme.atlassian.net/rest/*', methods: ['post'] },
        { url: 'https://*.files.example.com/*' },
        'https://hooks.example.com:8443/in',
        'http://plain.example.com/*',
      ],
      shoehorn: ['entities:read', 'secrets:read'],
    },
    config: {
      baseUrl: { label: 'Base URL', type: 'text' },
      apiToken: { label: 'Token', type: 'secret' },
    },
  },
};

/** A manifest that asks for every scope and one host. */
const open = {
  metadata: { slug: 'open', version: '1.0.0' },
  addon: {
    tier: 'scripted',
    permissions: { network: [{ url: 'https://api.example.com/*' }], shoehorn: ['entities:read', 'entities:write', 'secrets:read'] },
  },
};
const ok = { status: 200, body: '', headers: {} };

const thrown = (call: () => unknown): string => {
  try {
    call();
    return 'no throw';
  } catch (e) {
    return (e as Error).message;
  }
};

describe('createMockCtx with a manifest', () => {
  it('takes the addon from it', () => {
    const { ctx } = createMockCtx({ manifest });
    expect(ctx.addon).toEqual({ id: 'jira-sync', version: '2.1.0', tier: 'scripted' });
  });

  it('refuses a call without its scope, and allows the ones it has', () => {
    const { ctx } = createMockCtx({ manifest, entities: [{ serviceId: 'payments-api', name: 'Payments', type: 'service' }] });
    expect(ctx.entities.get('payments-api').entity?.name).toBe('Payments');
    expect(ctx.entities.list().total).toBe(1);
    const item = { serviceId: 'jira-sync:a', name: 'A', type: 'service' as const };
    expect(thrown(() => ctx.entities.upsert(item))).toBe('addon does not have entities:write permission');
    expect(thrown(() => ctx.entities.upsertMany([item]))).toBe('addon does not have entities:write permission');
    expect(thrown(() => ctx.entities.delete('jira-sync:a'))).toBe('addon does not have entities:write permission');
  });

  it.each([
    ['entities:admin', (ctx: ReturnType<typeof createMockCtx>['ctx']) => ctx.entities.upsert({ serviceId: 'a:x', name: 'X', type: 'service' }).status, 'created'],
    ['entities:admin', (ctx: ReturnType<typeof createMockCtx>['ctx']) => ctx.entities.list().total, 0],
    ['secrets:admin', (ctx: ReturnType<typeof createMockCtx>['ctx']) => ctx.secrets.list(), []],
  ])('%s covers the call', (scope, call, answer) => {
    const { ctx } = createMockCtx({
      manifest: { metadata: { slug: 'a' }, addon: { permissions: { shoehorn: [scope] } } },
    });
    expect(call(ctx)).toEqual(answer);
  });

  it.each<[string, string, string]>([
    ['GET', 'https://acme.atlassian.net/rest/api/3/search', 'sent'],
    ['POST', 'https://acme.atlassian.net/rest/api/3/issue', 'sent'],
    ['GET', 'https://acme.atlassian.net/rest', 'sent'],
    ['GET', 'https://acme.atlassian.net:443/rest/x?jql=a%20b#top', 'sent'],
    ['DELETE', 'https://acme.atlassian.net/rest/api/3/issue/1', "http request blocked: DELETE https://acme.atlassian.net/rest/api/3/issue/1 isn't allowed: this addon's permissions.network allows only GET, POST there"],
    ['GET', 'https://acme.atlassian.net/wiki/x', "http request blocked: GET https://acme.atlassian.net/wiki/x isn't allowed by this addon's permissions.network"],
    ['GET', 'https://acme.atlassian.net/rest/../wiki/x', "http request blocked: GET https://acme.atlassian.net/rest/../wiki/x isn't allowed by this addon's permissions.network"],
    ['GET', 'https://acme.atlassian.net/rest/%2e%2e/wiki/x', "http request blocked: GET https://acme.atlassian.net/rest/%2e%2e/wiki/x isn't allowed by this addon's permissions.network"],
    ['GET', 'https://acme.atlassian.net/restful', "http request blocked: GET https://acme.atlassian.net/restful isn't allowed by this addon's permissions.network"],
    ['GET', 'https://acme.atlassian.net/rest/x?token=s3cret', 'sent'],
    ['PUT', 'https://eu.files.example.com/a/b', 'sent'],
    ['GET', 'https://files.example.com/a', "http request blocked: GET https://files.example.com/a isn't allowed by this addon's permissions.network"],
    ['GET', 'https://evilfiles.example.com/a', "http request blocked: GET https://evilfiles.example.com/a isn't allowed by this addon's permissions.network"],
    ['POST', 'https://hooks.example.com:8443/in', 'sent'],
    ['POST', 'https://hooks.example.com/in', "http request blocked: POST https://hooks.example.com/in isn't allowed by this addon's permissions.network"],
    ['POST', 'https://hooks.example.com:8443/in/more', "http request blocked: POST https://hooks.example.com:8443/in/more isn't allowed by this addon's permissions.network"],
    ['GET', 'http://plain.example.com/x', "http request blocked: GET http://plain.example.com/x isn't allowed by this addon's permissions.network"],
    ['GET', 'https://ACME.atlassian.net/rest/x', 'sent'],
  ])('%s %s: %s', (method, url, answer) => {
    const { ctx, httpRequests, mockHttpResponse } = createMockCtx({ manifest });
    mockHttpResponse(() => true, ok);
    expect(thrown(() => (ctx.http.request(method, url), 'sent'))).toBe(answer === 'sent' ? 'no throw' : answer);
    expect(httpRequests).toHaveLength(answer === 'sent' ? 1 : 0);
  });

  it("never puts a refused URL's query in the message", () => {
    const { ctx } = createMockCtx({ manifest });
    expect(thrown(() => ctx.http.request('GET', 'https://other.example.org/x?token=s3cret#frag'))).toBe(
      "http request blocked: GET https://other.example.org/x isn't allowed by this addon's permissions.network",
    );
  });

  it('gives the same answers whatever order the network entries are in', () => {
    const reversed = structuredClone(manifest);
    reversed.addon.permissions.network.reverse();
    const urls = ['https://acme.atlassian.net/rest/x', 'https://acme.atlassian.net/wiki', 'https://eu.files.example.com/a', 'https://files.example.com/a'];
    for (const method of ['GET', 'POST', 'DELETE']) {
      for (const url of urls) {
        const a = createMockCtx({ manifest });
        const b = createMockCtx({ manifest: reversed });
        a.mockHttpResponse(() => true, ok);
        b.mockHttpResponse(() => true, ok);
        expect(thrown(() => b.ctx.http.request(method, url)), `${method} ${url}`).toBe(thrown(() => a.ctx.http.request(method, url)));
      }
    }
  });

  it('keeps a secret field out of config, and warns once for a secret the manifest does not declare', () => {
    const { ctx, logs, reset } = createMockCtx({
      manifest,
      config: { baseUrl: 'https://acme.atlassian.net', apiToken: 'left over in config', pageSize: 50, dryRun: false },
      secrets: { apiToken: 'tok', legacy: 'old' },
    });
    expect([ctx.config.get('baseUrl'), ctx.config.get('apiToken'), ctx.config.get('pageSize'), ctx.config.get('dryRun')]).toEqual([
      'https://acme.atlassian.net', '', '50', 'false',
    ]);
    expect([ctx.secrets.get('apiToken'), ctx.secrets.get('legacy'), ctx.secrets.get('legacy'), ctx.secrets.get('nothing')]).toEqual([
      'tok', 'old', 'old', '',
    ]);
    expect(logs).toEqual([
      { level: 'warn', message: 'secret "legacy" isn\'t declared in the manifest. Add it to addon.config with type "secret"' },
      { level: 'warn', message: 'secret "nothing" isn\'t declared in the manifest. Add it to addon.config with type "secret"' },
    ]);
    reset();
    ctx.secrets.get('legacy');
    expect(logs).toHaveLength(1);
  });

  it('warns about at most 20 names', () => {
    const { ctx, logs } = createMockCtx({ manifest });
    for (let i = 0; i < 30; i += 1) ctx.secrets.get(`undeclared-${i}`);
    expect(logs).toHaveLength(20);
  });
});

describe('createMockCtx without a manifest', () => {
  it.each<[string, unknown]>([
    ['no options', undefined],
    ['empty options', {}],
    ['options without one', { config: { a: 'b' } }],
    ['null', { manifest: null }],
    ['a file name', { manifest: 'manifest.json' }],
  ])('refuses to start: %s', (_name, options) => {
    expect(thrown(() => createMockCtx(options as never))).toBe(
      "createMockCtx needs your addon's manifest. Pass { manifest }, with manifest.json parsed: the mock takes the addon's slug and its permissions from it.",
    );
  });

  it('refuses a manifest without a slug, which every entity id starts with', () => {
    expect(thrown(() => createMockCtx({ manifest: { addon: { tier: 'scripted' } } }))).toBe(
      'createMockCtx: the manifest has no metadata.slug.',
    );
  });

  it('takes a manifest that asks for nothing, and grants nothing', () => {
    const { ctx } = createMockCtx({ manifest: { metadata: { slug: 'quiet' } } });
    expect(ctx.addon).toEqual({ id: 'quiet', version: '', tier: '' });
    expect(thrown(() => ctx.http.request('GET', 'https://api.example.com/x'))).toBe(
      "http request blocked: GET https://api.example.com/x isn't allowed by this addon's permissions.network",
    );
    expect(thrown(() => ctx.entities.list())).toBe('addon does not have entities:read permission');
    expect(thrown(() => ctx.secrets.list())).toBe('addon does not have secrets:read permission');
    expect(ctx.state.get('needs-no-permission')).toBeNull();
    expect(ctx.config.get('anything')).toBe('');
  });
});

describe('a request nobody registered an answer for', () => {
  it('throws and names the request, which still counts as sent', () => {
    const { ctx, httpRequests } = createMockCtx({ manifest });
    expect(thrown(() => ctx.http.request('get', 'https://acme.atlassian.net/rest/x?page=2'))).toBe(
      'createMockCtx: no answer is registered for GET https://acme.atlassian.net/rest/x?page=2. Register one with mockHttpResponse().',
    );
    expect(httpRequests.map(r => r.sent.url)).toEqual(['https://acme.atlassian.net/rest/x?page=2']);
  });

  it('throws for the page a redirect leads to as well', () => {
    const made = createMockCtx({ manifest });
    made.mockHttpResponse((_method, url) => url.endsWith('/start'), {
      status: 302, body: '', headers: { Location: 'https://acme.atlassian.net/rest/next' },
    });
    expect(thrown(() => made.ctx.http.request('GET', 'https://acme.atlassian.net/rest/start'))).toBe(
      'createMockCtx: no answer is registered for GET https://acme.atlassian.net/rest/next. Register one with mockHttpResponse().',
    );
  });

  it('leaves an error matcher to answer first', () => {
    const made = createMockCtx({ manifest });
    made.mockHttpError(() => true, new Error('request timed out'));
    expect(thrown(() => made.ctx.http.request('GET', 'https://acme.atlassian.net/rest/x'))).toBe('request timed out');
  });
});

describe('redirects', () => {
  const twoHosts = {
    metadata: { slug: 'r' },
    addon: {
      permissions: {
        network: [{ url: 'https://api.example.com/*' }, { url: 'https://files.example.com/*', methods: ['GET'] }],
      },
    },
  };

  function mock(redirects: Record<string, [number, string]>): ReturnType<typeof createMockCtx> {
    const made = createMockCtx({ manifest: twoHosts });
    for (const [from, [status, to]] of Object.entries(redirects)) {
      made.mockHttpResponse((_method, url) => url === from, { status, body: '', headers: { Location: to } });
    }
    made.mockHttpResponse((_method, url) => url.endsWith('/end'), { status: 200, body: '{"done":true}', headers: {} });
    return made;
  }

  it('follows one to the answer registered for where it leads, relative locations included', () => {
    const made = mock({ 'https://api.example.com/a/start': [302, '../b/end'] });
    expect(made.ctx.http.request('GET', 'https://api.example.com/a/start')).toEqual({ status: 200, body: { done: true }, headers: {} });
    expect(made.httpRequests.map(r => `${r.sent.method} ${r.sent.url}`)).toEqual([
      'GET https://api.example.com/a/start', 'GET https://api.example.com/b/end',
    ]);
    expect(made.httpRequests[1].options).toBeUndefined();
  });

  it.each<[number, string, string, string]>([
    [301, 'GET', '', ''], [302, 'GET', '', ''], [303, 'GET', '', ''],
    [307, 'POST', 'payload', 'application/json'], [308, 'POST', 'payload', 'application/json'],
  ])('a %i sends the next request as %s', (status, method, body, contentType) => {
    const made = mock({ 'https://api.example.com/start': [status, 'https://api.example.com/end'] });
    made.ctx.http.request('POST', 'https://api.example.com/start', {
      body: 'payload',
      headers: { 'Content-Type': 'application/json', 'X-Api-Key': 'k' },
    });
    const next = made.httpRequests[1].sent;
    expect([next.method, next.body, next.headers['content-type'] ?? '', next.headers['x-api-key']]).toEqual([method, body, contentType, 'k']);
  });

  it('keeps credentials with the host they were sent to, for the rest of the chain', () => {
    const made = mock({
      'https://api.example.com/start': [302, 'https://files.example.com/hop'],
      'https://files.example.com/hop': [302, 'https://api.example.com/end'],
    });
    made.ctx.http.request('GET', 'https://api.example.com/start', {
      headers: { Authorization: 'Bearer t', Cookie: 'a=b', 'X-Api-Key': 'k' },
    });
    expect(made.httpRequests.map(r => Object.keys(r.sent.headers).sort())).toEqual([
      ['authorization', 'cookie', 'x-api-key'], ['x-api-key'], ['x-api-key'],
    ]);
  });

  it('refuses a hop the manifest does not list, by its origin only', () => {
    const elsewhere = mock({ 'https://api.example.com/start': [302, 'https://evil.example.org/collect?token=s3cret'] });
    expect(thrown(() => elsewhere.ctx.http.request('GET', 'https://api.example.com/start'))).toBe(
      "redirect to https://evil.example.org blocked: it isn't in this addon's permissions.network",
    );
    const wrongMethod = mock({ 'https://api.example.com/start': [307, 'https://files.example.com/end'] });
    expect(thrown(() => wrongMethod.ctx.http.request('POST', 'https://api.example.com/start'))).toBe(
      "redirect to https://files.example.com blocked: this addon's permissions.network doesn't allow POST there",
    );
  });

  // Five requests go out and the fifth redirect isn't followed, as the suite records it
  // (http/redirect-limits). The mock sent six before that scenario existed.
  it('gives up at the fifth redirect', () => {
    const made = createMockCtx({ manifest: twoHosts });
    made.mockHttpResponse(() => true, { status: 302, body: '', headers: { Location: 'https://api.example.com/again' } });
    expect(thrown(() => made.ctx.http.request('GET', 'https://api.example.com/start'))).toBe('too many redirects or redirect blocked');
    expect(made.httpRequests).toHaveLength(5);
  });

  it('follows no redirect to plain HTTP, whatever the manifest lists', () => {
    const made = mock({ 'https://api.example.com/start': [302, 'http://api.example.com/end'] });
    expect(thrown(() => made.ctx.http.request('GET', 'https://api.example.com/start'))).toBe('request blocked by security policy');
    expect(made.httpRequests).toHaveLength(1);
  });

  it('hands a redirect without a Location to the addon as it is', () => {
    const made = createMockCtx({ manifest: twoHosts });
    made.mockHttpResponse(() => true, { status: 304, body: '', headers: {} });
    expect(made.ctx.http.request('GET', 'https://api.example.com/x').status).toBe(304);
  });
});

describe('what an answer becomes', () => {
  it.each<[string, unknown, unknown]>([
    ['JSON text', '{"a":[1,2]}', { a: [1, 2] }],
    ['a JSON string', '"quoted"', 'quoted'],
    ['a number as text', '42', 42],
    ['plain text', 'not json', 'not json'],
    ['nothing', '', ''],
    ['no body at all', undefined, ''],
    ['an object, as the test gave it', { a: 1 }, { a: 1 }],
    ['null', null, null],
  ])('%s', (_name, body, answer) => {
    const made = createMockCtx({ manifest: open });
    made.mockHttpResponse(() => true, { status: 200, body, headers: { 'Set-Cookie': 'a=b', Server: 'nginx', 'X-Request-Id': '1' } });
    const got = made.ctx.http.request('GET', 'https://api.example.com/x');
    expect(got.body).toEqual(answer);
    expect(Object.keys(got.headers)).toEqual(['x-request-id']);
  });
});

describe('errors', () => {
  it('are Errors whose message and code are listed, as Shoehorn throws them', () => {
    const { ctx } = createMockCtx({ manifest: open });
    try {
      ctx.entities.delete('missing');
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect(isAddonError(e)).toBe(true);
      expect(Object.keys(e as Error)).toEqual(['message', 'code']);
      expect(JSON.parse(JSON.stringify(e))).toEqual({
        message: 'delete entity failed: entity not found: missing',
        code: ErrorCode.NOT_FOUND,
      });
    }
  });

  it.each<[string, (ctx: AddonContext) => unknown, string]>([
    ['a wrong type', ctx => ctx.entities.get(5 as never), 'VALIDATION'],
    ['a rule', ctx => ctx.entities.upsert({ serviceId: 'elsewhere:a', name: 'A', type: 'service' }), 'VALIDATION'],
    ['something that is not there', ctx => ctx.entities.delete('open:none'), 'NOT_FOUND'],
    ['a host the manifest does not list', ctx => ctx.http.request('GET', 'https://other.example.org/x'), 'PERMISSION_DENIED'],
    ['a secret key that is not text', ctx => ctx.secrets.get({} as never), 'VALIDATION'],
    ['a state key that is not text', ctx => ctx.state.get(5 as never), 'VALIDATION'],
  ])('carry the code for %s', (_name, call, code) => {
    const { ctx } = createMockCtx({ manifest: open });
    let caught: unknown;
    try {
      call(ctx);
    } catch (e) {
      caught = e;
    }
    expect(isAddonError(caught)).toBe(true);
    expect((caught as { code: string }).code).toBe(code);
  });

  it('are PERMISSION_DENIED before anything else when the scope is missing', () => {
    const { ctx } = createMockCtx({ manifest: { metadata: { slug: 'quiet' } } });
    expect(() => ctx.entities.get(5 as never)).toThrow('addon does not have entities:read permission');
    expect(() => ctx.secrets.get(5 as never)).toThrow('addon does not have secrets:read permission');
  });
});

describe('mockHttpFailure', () => {
  it.each<['connection' | 'timeout' | 'dns' | undefined, string]>([
    [undefined, 'http request failed'],
    ['connection', 'http request failed'],
    ['timeout', 'request timed out'],
    ['dns', 'dns resolution failed'],
  ])('makes the request fail as Shoehorn reports a %s failure', (kind, message) => {
    const made = createMockCtx({ manifest: open });
    made.mockHttpFailure((method, url) => method === 'GET' && url.endsWith('/items'), kind);
    made.mockHttpResponse(() => true, ok);
    let caught: unknown;
    try {
      made.ctx.http.request('GET', 'https://api.example.com/items');
    } catch (e) {
      caught = e;
    }
    expect(JSON.parse(JSON.stringify(caught))).toEqual({ message, code: 'UPSTREAM' });
    expect(made.httpRequests).toHaveLength(1);
    // Another request is answered as usual.
    expect(made.ctx.http.request('POST', 'https://api.example.com/items').status).toBe(200);
  });

  it('is cleared by resetAll and kept by reset', () => {
    const made = createMockCtx({ manifest: open });
    made.mockHttpFailure(() => true);
    made.reset();
    expect(() => made.ctx.http.request('GET', 'https://api.example.com/items')).toThrow('http request failed');
    made.resetAll();
    expect(() => made.ctx.http.request('GET', 'https://api.example.com/items')).toThrow('no answer is registered');
  });
});
