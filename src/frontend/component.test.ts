import { describe, it, expect, vi } from 'vitest';
import { extractPlainProps, wrapVanillaComponent, DEFAULT_PROP_KEYS } from './component.js';
import type { ComponentFactory } from './types.js';

describe('extractPlainProps', () => {
  it('returns empty object for empty props and keys', () => {
    expect(extractPlainProps({}, [])).toEqual({});
  });

  it('returns empty object for null input', () => {
    expect(extractPlainProps(null as any, ['a'])).toEqual({});
  });

  it('returns empty object for non-object input', () => {
    expect(extractPlainProps('string' as any, ['a'])).toEqual({});
  });

  it('extracts plain values by key', () => {
    const result = extractPlainProps({ a: 1, b: 'two' }, ['a', 'b']);
    expect(result).toEqual({ a: 1, b: 'two' });
  });

  it('calls function-valued props', () => {
    const result = extractPlainProps({ a: () => 42 }, ['a']);
    expect(result).toEqual({ a: 42 });
  });

  it('excludes undefined values', () => {
    const result = extractPlainProps({ a: undefined, b: 1 }, ['a', 'b']);
    expect(result).toEqual({ b: 1 });
  });

  it('silently skips throwing getters', () => {
    const obj: Record<string, unknown> = {};
    Object.defineProperty(obj, 'bad', {
      get() { throw new Error('inaccessible'); },
      enumerable: true,
    });
    obj.good = 'ok';
    const result = extractPlainProps(obj, ['bad', 'good']);
    expect(result).toEqual({ good: 'ok' });
  });

  it('uses DEFAULT_PROP_KEYS when no keys provided', () => {
    const props: Record<string, unknown> = { entityId: 'e-1', entityType: 'service' };
    const result = extractPlainProps(props);
    expect(result).toEqual({ entityId: 'e-1', entityType: 'service' });
  });
});

describe('wrapVanillaComponent', () => {
  it('returns function with $$typeof symbol', () => {
    const factory: ComponentFactory = ({ target }) => ({
      destroy() { target.innerHTML = ''; },
    });
    const wrapped = wrapVanillaComponent(factory);
    expect(typeof wrapped).toBe('function');
    expect((wrapped as any).$$typeof).toBe(Symbol.for('svelte.component'));
  });

  it('creates container and calls factory', () => {
    const factoryFn = vi.fn(({ target }: { target: HTMLElement; props: Record<string, unknown> }) => ({
      destroy() { target.innerHTML = ''; },
    }));

    const wrapped = wrapVanillaComponent(factoryFn as any);

    // Simulate Svelte 5 calling: Component(anchor, props)
    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, { entityId: 'e-1' });
    expect(factoryFn).toHaveBeenCalledOnce();
    expect(factoryFn.mock.calls[0][0].target).toBeInstanceOf(HTMLElement);
    expect(factoryFn.mock.calls[0][0].props).toEqual({ entityId: 'e-1' });
    expect(typeof cleanup).toBe('function');
  });

  it('cleanup calls destroy and removes container', () => {
    const destroyFn = vi.fn();
    const factory: ComponentFactory = () => ({ destroy: destroyFn });
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, {});
    // Container was inserted before anchor
    expect(parent.querySelectorAll('div').length).toBe(1);

    cleanup();
    expect(destroyFn).toHaveBeenCalledOnce();
    expect(parent.querySelectorAll('div').length).toBe(0);
  });

  // Phase 3.1: error boundary
  it('does not throw when factory throws — renders error fallback', () => {
    const factory: ComponentFactory = () => { throw new Error('boom'); };
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    // Should NOT throw — error is caught and rendered into container
    const cleanup = (wrapped as Function)(anchor, {});
    expect(typeof cleanup).toBe('function');
    // Container should contain some error indication
    const container = parent.querySelector('div');
    expect(container).toBeTruthy();
  });

  it('does not throw when destroy throws', () => {
    const factory: ComponentFactory = () => ({
      destroy() { throw new Error('destroy boom'); },
    });
    const wrapped = wrapVanillaComponent(factory);

    const parent = document.createElement('div');
    const anchor = document.createComment('anchor');
    parent.appendChild(anchor);

    const cleanup = (wrapped as Function)(anchor, {});
    // Should NOT throw — destroy error is caught
    expect(() => cleanup()).not.toThrow();
    // Container should still be removed
    expect(parent.querySelectorAll('div').length).toBe(0);
  });
});
