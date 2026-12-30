import { describe, expect, it } from 'vitest';
import { createMockCtx } from './index.js';

const manifest = {
  metadata: { slug: 'tracker', version: '1.0.0' },
  addon: {
    permissions: { network: [{ url: 'https://*.example.com/*' }], shoehorn: ['secrets:read'] },
    config: {
      token: { type: 'secret', hosts: ['api.example.com'] },
      free: { type: 'secret' },
    },
  },
};

function mock(secrets: Record<string, string> = { token: 's3cret', free: 'open' }) {
  const made = createMockCtx({ manifest, secrets });
  made.mockHttpResponse(() => true, { status: 200, body: {}, headers: {} });
  return made;
}

describe('secretHeaders', () => {
  it('sends the secret and keeps it out of what the addon passed', () => {
    const { ctx, httpRequests } = mock();
    ctx.http.request('GET', 'https://api.example.com/x', { secretHeaders: { Authorization: { secret: 'token', prefix: 'Bearer ' } } });
    expect(httpRequests[0]!.sent.headers).toEqual({ authorization: 'Bearer s3cret' });
    expect(JSON.stringify(httpRequests[0]!.options)).not.toContain('s3cret');
  });

  it('writes basic authentication in UTF-8', () => {
    const { ctx, httpRequests } = mock({ token: 'l\u00f6sen' });
    ctx.http.request('GET', 'https://api.example.com/x', { secretHeaders: { Authorization: { secret: 'token', username: 'bot' } } });
    const sent = httpRequests[0]!.sent.headers.authorization!;
    expect(Buffer.from(sent.replace('Basic ', ''), 'base64').toString('utf8')).toBe('bot:l\u00f6sen');
  });

  it.each([
    ['another host', 'https://files.example.com/x', 'token', 'PERMISSION_DENIED'],
    ['a secret without hosts', 'https://api.example.com/x', 'free', 'PERMISSION_DENIED'],
  ])('refuses %s and sends nothing', (_, url, secret, code) => {
    const { ctx, httpRequests } = mock();
    expect(() => ctx.http.request('GET', url, { secretHeaders: { 'X-Key': { secret } } })).toThrow(expect.objectContaining({ code }));
    expect(httpRequests).toHaveLength(0);
  });

  it('says when the secret is not set', () => {
    const { ctx } = mock({});
    expect(() => ctx.http.request('GET', 'https://api.example.com/x', { secretHeaders: { 'X-Key': { secret: 'token' } } })).toThrow(
      expect.objectContaining({ code: 'NOT_FOUND' }),
    );
  });

  it('refuses to read a secret with hosts, and still reads one without', () => {
    const { ctx } = mock();
    expect(() => ctx.secrets.get('token')).toThrow(expect.objectContaining({ code: 'PERMISSION_DENIED' }));
    expect(ctx.secrets.get('free')).toBe('open');
  });

  it('refuses a header servers repeat in their answers', () => {
    const { ctx, httpRequests } = mock();
    expect(() => ctx.http.request('GET', 'https://api.example.com/x', { secretHeaders: { 'X-Request-ID': { secret: 'token' } } })).toThrow(
      expect.objectContaining({ code: 'VALIDATION' }),
    );
    expect(httpRequests).toHaveLength(0);
  });

  it.each(['api.example.com', [], ['https://api.example.com'], ['10.0.0.1'], ['[::1]'], ['api.example.com/v1'], ['*'], ['*.com'], ['*.com:8443'], ['localhost'], ['example.com'], ['api.example.com:8443'], [1]])(
    'does not take %j for hosts',
    hosts => {
      const bad = { ...manifest, addon: { ...manifest.addon, config: { token: { type: 'secret', hosts } } } };
      expect(() => createMockCtx({ manifest: bad })).toThrow('addon.config.token.hosts');
    },
  );

  it.each([['api.example.com'], ['*.example.com'], ['*.eu.example.com'], ['API.example.com:443']])('takes %j, as publishing does', host => {
    const good = { ...manifest, addon: { ...manifest.addon, config: { token: { type: 'secret', hosts: [host] } } } };
    expect(() => createMockCtx({ manifest: good })).not.toThrow();
  });

  it('does not take hosts on a field that is no secret', () => {
    const bad = { ...manifest, addon: { ...manifest.addon, config: { url: { type: 'text', hosts: ['api.example.com'] } } } };
    expect(() => createMockCtx({ manifest: bad })).toThrow('addon.config.url.hosts is only for a secret');
  });

  it.each(['', 'a b', '-a', '.a', 'a\u001b[2J', 'l\u00f6sen', 'a'.repeat(129)])('does not take %j for the name of a field', key => {
    const bad = { ...manifest, addon: { ...manifest.addon, config: { [key]: { type: 'text' } } } };
    expect(() => createMockCtx({ manifest: bad })).toThrow('addon.config has a field named');
  });
});
