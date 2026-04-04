// DX pain point tests — things developers would actually hit building addons.
// These document real behavior gaps, not type abuse.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createMockCtx } from './mock-ctx.js';
import type { AddonEntity } from '../backend/types.js';

// ---------------------------------------------------------------------------
// Entity shallow copy: nested fields (tags, links) still share references
// ---------------------------------------------------------------------------

describe('entity nested field isolation (deep copy)', () => {
  it('mutating tags from get() does NOT corrupt the store', () => {
    const { ctx } = createMockCtx({
      entities: [{
        serviceId: 'svc',
        name: 'svc',
        type: 'service',
        tags: ['original'],
        links: [{ name: 'Docs', url: 'https://docs.example.com' }],
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      }],
    });

    const { entity } = ctx.entities.get('svc');
    entity.tags!.push('injected');

    const { entity: fresh } = ctx.entities.get('svc');
    // structuredClone protects nested arrays
    expect(fresh.tags).toEqual(['original']);
    expect(fresh.tags).not.toContain('injected');
  });

  it('mutating links from get() does NOT corrupt the store', () => {
    const { ctx } = createMockCtx({
      entities: [{
        serviceId: 'svc',
        name: 'svc',
        type: 'service',
        links: [{ name: 'Docs', url: 'https://docs.example.com' }],
        createdAt: '2025-01-01T00:00:00Z',
        updatedAt: '2025-01-01T00:00:00Z',
      }],
    });

    const { entity } = ctx.entities.get('svc');
    entity.links![0].name = 'MUTATED';

    const { entity: fresh } = ctx.entities.get('svc');
    // structuredClone protects nested objects
    expect(fresh.links![0].name).toBe('Docs');
  });
});

// ---------------------------------------------------------------------------
// resetAll doesn't reset config/secrets — surprising for "all"
// ---------------------------------------------------------------------------

describe('resetAll clears config/secrets', () => {
  it('config and secrets are cleared by resetAll', () => {
    const mock = createMockCtx({
      config: { apiUrl: 'https://api.example.com' },
      secrets: { token: 'secret-123' },
    });
    mock.resetAll();

    // resetAll means ALL — config and secrets are gone too
    expect(mock.ctx.config.get('apiUrl')).toBe('');
    expect(mock.ctx.secrets.get('token')).toBe('');
    expect(mock.ctx.secrets.list()).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// extractPlainProps silently drops custom props
// ---------------------------------------------------------------------------

describe('extractPlainProps passes through all props', () => {
  it('custom props are included by default (no longer dropped)', async () => {
    const { wrapVanillaComponent } = await import('../frontend/component.js');
    let receivedProps: Record<string, unknown> = {};

    const comp = wrapVanillaComponent(({ props }) => {
      receivedProps = { ...props };
      return { destroy() {} };
    });

    const anchor = document.createComment('');
    document.body.appendChild(anchor);

    const teardown = (comp as any)(anchor, {
      addonSlug: 'my-addon',
      entityId: 'svc-1',
      myCustomField: 'important-data',
      dashboardFilter: { team: 'platform' },
    });

    // Standard props work
    expect(receivedProps.addonSlug).toBe('my-addon');
    expect(receivedProps.entityId).toBe('svc-1');

    // Custom props are now passed through
    expect(receivedProps.myCustomField).toBe('important-data');
    expect(receivedProps.dashboardFilter).toEqual({ team: 'platform' });

    teardown();
  });

  it('$$ prefixed props are excluded (Svelte internals)', async () => {
    const { extractPlainProps } = await import('../frontend/component.js');
    const result = extractPlainProps({
      entityId: 'svc-1',
      $$slots: {},
      $$scope: { ctx: [] },
      myProp: 'hello',
    });
    expect(result.entityId).toBe('svc-1');
    expect(result.myProp).toBe('hello');
    expect(result).not.toHaveProperty('$$slots');
    expect(result).not.toHaveProperty('$$scope');
  });

  it('explicit propKeys still restricts extraction', async () => {
    const { wrapVanillaComponent } = await import('../frontend/component.js');
    let receivedProps: Record<string, unknown> = {};

    const comp = wrapVanillaComponent(
      ({ props }) => {
        receivedProps = { ...props };
        return { destroy() {} };
      },
      ['addonSlug'],
    );

    const anchor = document.createComment('');
    document.body.appendChild(anchor);
    const teardown = (comp as any)(anchor, {
      addonSlug: 'my-addon',
      entityId: 'svc-1',
      myCustomField: 'important-data',
    });

    expect(receivedProps.addonSlug).toBe('my-addon');
    // Explicitly restricted — only addonSlug extracted
    expect(receivedProps.entityId).toBeUndefined();
    expect(receivedProps.myCustomField).toBeUndefined();

    teardown();
  });
});

// ---------------------------------------------------------------------------
// timeAgo locale-dependent output breaks snapshot tests
// ---------------------------------------------------------------------------

describe('timeAgo deterministic output', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('dates older than 30 days return ISO date (locale-independent)', async () => {
    const { timeAgo } = await import('../frontend/html.js');
    vi.setSystemTime(new Date('2025-06-01T12:00:00Z'));

    const result = timeAgo('2024-01-15T00:00:00Z');
    // Returns YYYY-MM-DD format — deterministic across all locales
    expect(result).toBe('2024-01-15');
  });
});

// ---------------------------------------------------------------------------
// btoa declared but atob missing from global types
// ---------------------------------------------------------------------------

describe('global type declarations', () => {
  it('btoa is declared as a global', () => {
    // The SDK declares `btoa` in the global scope for QuickJS compatibility
    // but does NOT declare `atob`. If the runtime provides both,
    // developers using atob will get a TypeScript error even though it works.
    // This is a types-only issue — we verify btoa exists as declared.
    expect(typeof btoa).toBe('function');
  });
});

// ---------------------------------------------------------------------------
// injectStyles in shadow DOM doesn't work
// ---------------------------------------------------------------------------

describe('injectStyles shadow DOM support', () => {
  it('default injects into document.head', async () => {
    const { injectStyles } = await import('../frontend/styles.js');
    document.querySelector('style[data-addon-styles="shoehorn-sdk"]')?.remove();
    injectStyles();
    expect(document.querySelector('style[data-addon-styles="shoehorn-sdk"]')).toBeTruthy();
    document.querySelector('style[data-addon-styles="shoehorn-sdk"]')?.remove();
  });

  it('accepts shadow root as target', async () => {
    const { injectStyles } = await import('../frontend/styles.js');
    document.querySelector('style[data-addon-styles="shoehorn-sdk"]')?.remove();

    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });

    // Inject into shadow root instead of document.head
    injectStyles(shadow);

    const inShadow = shadow.querySelector('style[data-addon-styles="shoehorn-sdk"]');
    const inHead = document.querySelector('style[data-addon-styles="shoehorn-sdk"]');
    expect(inShadow).toBeTruthy();
    expect(inShadow?.textContent).toContain('sh-widget');
    expect(inHead).toBeNull(); // NOT in document.head

    host.remove();
  });

  it('is idempotent per target', async () => {
    const { injectStyles } = await import('../frontend/styles.js');

    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });

    injectStyles(shadow);
    injectStyles(shadow);
    injectStyles(shadow);

    const styles = shadow.querySelectorAll('style[data-addon-styles="shoehorn-sdk"]');
    expect(styles.length).toBe(1);

    host.remove();
  });

  it('ADDON_STYLES constant is available for manual injection', async () => {
    const { ADDON_STYLES } = await import('../frontend/styles.js');
    expect(typeof ADDON_STYLES).toBe('string');
    expect(ADDON_STYLES.length).toBeGreaterThan(100);
    expect(ADDON_STYLES).toContain('sh-widget');
  });
});

// ---------------------------------------------------------------------------
// wrapVanillaComponent async factory behavior
// ---------------------------------------------------------------------------

describe('wrapVanillaComponent async factory detection', () => {
  it('async factory triggers console.warn with helpful message', async () => {
    const { wrapVanillaComponent } = await import('../frontend/component.js');
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    const comp = wrapVanillaComponent((async ({ target }) => {
      await new Promise(r => setTimeout(r, 10));
      target.textContent = 'loaded';
      return { destroy() {} };
    }) as any);

    const anchor = document.createComment('');
    document.body.appendChild(anchor);
    const teardown = (comp as any)(anchor, {});

    // SDK detects Promise return and warns
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining('Factories must be synchronous'),
    );

    // Error fallback rendered (same as sync throw)
    const container = anchor.previousSibling as HTMLElement;
    expect(container.innerHTML).toContain('failed to load');

    // Teardown is safe — instance was set to null
    expect(() => teardown()).not.toThrow();

    anchor.remove();
    warnSpy.mockRestore();
  });
});

// ---------------------------------------------------------------------------
// Multiple component mounts share the same container class
// ---------------------------------------------------------------------------

describe('multiple component instances', () => {
  it('each mount creates its own container div', async () => {
    const { wrapVanillaComponent } = await import('../frontend/component.js');
    const targets: HTMLElement[] = [];

    const comp = wrapVanillaComponent(({ target }) => {
      targets.push(target);
      return { destroy() {} };
    });

    const parent = document.createElement('div');
    document.body.appendChild(parent);

    const anchor1 = document.createComment('');
    const anchor2 = document.createComment('');
    parent.appendChild(anchor1);
    parent.appendChild(anchor2);

    const teardown1 = (comp as any)(anchor1, {});
    const teardown2 = (comp as any)(anchor2, {});

    // Each mount gets its own container
    expect(targets).toHaveLength(2);
    expect(targets[0]).not.toBe(targets[1]);

    // Both containers are in the DOM
    expect(targets[0].parentNode).toBe(parent);
    expect(targets[1].parentNode).toBe(parent);

    teardown1();
    teardown2();
    parent.remove();
  });

  it('teardown only removes its own container', async () => {
    const { wrapVanillaComponent } = await import('../frontend/component.js');
    const targets: HTMLElement[] = [];

    const comp = wrapVanillaComponent(({ target }) => {
      targets.push(target);
      return { destroy() {} };
    });

    const parent = document.createElement('div');
    document.body.appendChild(parent);
    const anchor1 = document.createComment('');
    const anchor2 = document.createComment('');
    parent.appendChild(anchor1);
    parent.appendChild(anchor2);

    const teardown1 = (comp as any)(anchor1, {});
    const teardown2 = (comp as any)(anchor2, {});

    teardown1();
    // Second component's container should still be in the DOM
    expect(targets[1].parentNode).toBe(parent);

    teardown2();
    parent.remove();
  });
});

// ---------------------------------------------------------------------------
// config.get cannot distinguish "not set" from "set to empty string"
// ---------------------------------------------------------------------------

describe('config.get empty string ambiguity', () => {
  it('missing key and empty-string value are indistinguishable', () => {
    const { ctx } = createMockCtx({
      config: { emptyKey: '' },
    });

    const missing = ctx.config.get('nonexistent');
    const empty = ctx.config.get('emptyKey');

    // Both return '' — developer can't tell if a key was configured or not
    expect(missing).toBe('');
    expect(empty).toBe('');
    expect(missing).toBe(empty);
  });
});

// ---------------------------------------------------------------------------
// Error message quality
// ---------------------------------------------------------------------------

describe('error message quality', () => {
  it('entity not found error includes the ID', () => {
    const { ctx } = createMockCtx();
    expect(() => ctx.entities.get('my-service-123'))
      .toThrow('Entity not found: my-service-123');
  });

  it('entity not found on delete includes the ID', () => {
    const { ctx } = createMockCtx();
    expect(() => ctx.entities.delete('gone-service'))
      .toThrow('Entity not found: gone-service');
  });
});

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeEntity(id: string): AddonEntity {
  return {
    serviceId: id,
    name: id,
    type: 'service',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
  };
}
