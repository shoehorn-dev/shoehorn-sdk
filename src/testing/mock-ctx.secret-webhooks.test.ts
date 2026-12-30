import { describe, expect, it } from 'vitest';
import { createMockCtx } from './index.js';

const manifest = (webhook: unknown): object => ({
  metadata: { slug: 'tracker', version: '1.0.0' },
  addon: { permissions: { shoehorn: ['secrets:read'] }, config: { hook: { type: 'secret', webhook }, free: { type: 'secret' } } },
});

describe('a secret that checks webhooks', () => {
  it('is listed and cannot be read', () => {
    const { ctx } = createMockCtx({ manifest: manifest('github'), secrets: { hook: 's3cret', free: 'open' } });
    expect(() => ctx.secrets.get('hook')).toThrow(expect.objectContaining({ code: 'PERMISSION_DENIED' }));
    expect(ctx.secrets.list()).toEqual(['free', 'hook']);
    expect(ctx.secrets.get('free')).toBe('open');
  });

  it.each(['nobody', '', 'GitHub', 1, ['github'], 'toString'])('refuses the sender %j', sender => {
    expect(() => createMockCtx({ manifest: manifest(sender) })).toThrow(/webhook has to be one of github, gitlab, standard, stripe/);
  });

  it.each([
    ['a text field', {}, { type: 'text', webhook: 'github' }, /only for a secret/],
    ['a secret with hosts', {}, { type: 'secret', webhook: 'github', hosts: ['a.example.com'] }, /can't go with hosts/],
    ['a declarative addon', { tier: 'declarative' }, { type: 'secret', webhook: 'github' }, /declarative addon has none/],
  ])('refuses it on %s, as publishing does', (_, addon, hook, says) => {
    expect(() => createMockCtx({ manifest: { metadata: { slug: 'tracker' }, addon: { ...addon, config: { hook } } } })).toThrow(says);
  });

  it('reads null as not set', () => {
    const { ctx } = createMockCtx({ manifest: manifest(null), secrets: { hook: 'open' } });
    expect(ctx.secrets.get('hook')).toBe('open');
  });
});
