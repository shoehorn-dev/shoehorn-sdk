import { describe, it, expect } from 'vitest';

describe('top-level import', () => {
  it('throws descriptive error when imported directly', async () => {
    await expect(() => import('./index.js')).rejects.toThrow(
      '@shoehorn-dev/addon-sdk has no top-level export',
    );
  });
});

describe('subpath imports resolve correctly', () => {
  it('backend subpath loads (type-only exports)', async () => {
    const mod = await import('./backend/index.js');
    expect(mod).toBeDefined();
  });

  it('frontend subpath loads with runtime exports', async () => {
    const mod = await import('./frontend/index.js');
    expect(typeof mod.wrapVanillaComponent).toBe('function');
    expect(typeof mod.esc).toBe('function');
    expect(typeof mod.h).toBe('function');
    expect(typeof mod.badge).toBe('function');
    expect(typeof mod.link).toBe('function');
    expect(typeof mod.skeletons).toBe('function');
    expect(typeof mod.timeAgo).toBe('function');
    expect(typeof mod.injectStyles).toBe('function');
    expect(typeof mod.extractPlainProps).toBe('function');
  });

  it('testing subpath loads with createMockCtx', async () => {
    const mod = await import('./testing/index.js');
    expect(typeof mod.createMockCtx).toBe('function');
  });
});
